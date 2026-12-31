import { Button } from "../../components";
import type { Provider } from "./signIn";

/** The two accounts, the same everywhere. `busy` is the one being opened. */
export function SignInButtons({
  busy,
  onPress,
}: {
  busy: Provider | null;
  onPress: (provider: Provider) => void;
}) {
  return (
    <>
      <Button
        title="Continue with Google"
        variant="light"
        logo={require("../../../assets/images/google.svg")}
        busy={busy === "google"}
        disabled={busy !== null}
        onPress={() => onPress("google")}
      />
      <Button
        title="Continue with GitHub"
        variant="dark"
        logo={require("../../../assets/images/github.svg")}
        busy={busy === "github"}
        disabled={busy !== null}
        onPress={() => onPress("github")}
      />
    </>
  );
}
