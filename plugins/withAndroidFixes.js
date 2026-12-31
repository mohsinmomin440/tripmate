const {
  AndroidConfig,
  withAndroidStyles,
  withAppBuildGradle,
  withGradleProperties,
} = require("expo/config-plugins");

const CMAKE_ARG = 'arguments "-DCMAKE_OBJECT_PATH_MAX=250"';
const CMAKE_BLOCK = [
  "        externalNativeBuild {",
  "            cmake {",
  `                ${CMAKE_ARG}`,
  "            }",
  "        }",
].join("\n");

const ENV_BLOCK = `
tasks.withType(com.facebook.react.tasks.BundleHermesCTask).configureEach {
    inputs.files(rootProject.file("../.env")).withPropertyName("tripmateEnv")
}
`;

const GRADLE_PROPERTIES = {
  "android.enableMinifyInReleaseBuilds": "false",
  "expo.useLegacyPackaging": "true",
  "android.kotlinVersion": "2.3.21",
};

/**
 * Configures Android prebuild output without editing the generated android/ folder:
 * 1. Keeps CMake/Ninja object paths under Windows' 260-char path limit.
 * 2. Rebuilds the JavaScript bundle when .env changes. Gradle does not watch .env,
 *    so without this a new APK would silently keep the old keys.
 * 3. Gives system dialogs (date, time) and text cursors the green of src/theme.ts.
 * 4. Disables R8/minify in release builds as required by docs/03-CODE-GUIDE.md.
 * 5. Compresses native libraries, which makes the APK about half the size.
 * 6. Uses Kotlin 2.3: Firebase is built with 2.4, which Expo's default 2.2 cannot read.
 */
module.exports = function withAndroidFixes(config) {
  config = withAppBuildGradle(config, (mod) => {
    const contents = mod.modResults.contents;
    if (!contents.includes("CMAKE_OBJECT_PATH_MAX")) {
      if (!contents.includes("defaultConfig {")) {
        throw new Error(
          "withAndroidFixes: could not find defaultConfig { in android/app/build.gradle",
        );
      }
      mod.modResults.contents = contents.replace(
        "defaultConfig {",
        `defaultConfig {\n${CMAKE_BLOCK}`,
      );
    }
    if (!mod.modResults.contents.includes("tripmateEnv")) {
      mod.modResults.contents += ENV_BLOCK;
    }
    return mod;
  });

  config = withAndroidStyles(config, (mod) => {
    mod.modResults = AndroidConfig.Styles.assignStylesValue(mod.modResults, {
      add: true,
      parent: AndroidConfig.Styles.getAppThemeGroup(),
      name: "colorAccent",
      value: "#0d5c3b",
    });
    return mod;
  });

  config = withGradleProperties(config, (mod) => {
    for (const [key, value] of Object.entries(GRADLE_PROPERTIES)) {
      const entry = mod.modResults.find(
        (item) => item.type === "property" && item.key === key,
      );
      if (entry) entry.value = value;
      else mod.modResults.push({ type: "property", key, value });
    }
    return mod;
  });

  return config;
};
