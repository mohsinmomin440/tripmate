const { existsSync } = require("node:fs");
const { join } = require("node:path");

const FILE = "./google-services.json"; // from the Firebase console, not in git

/** Without the file the build still works, for guests only. */
module.exports = ({ config }) => {
  if (!existsSync(join(__dirname, FILE))) return config;
  return {
    ...config,
    android: { ...config.android, googleServicesFile: FILE },
    plugins: [...config.plugins, "@react-native-firebase/app"],
  };
};
