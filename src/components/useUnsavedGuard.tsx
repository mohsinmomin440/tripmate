import { usePreventRemove } from "expo-router";
import { useState } from "react";
import { Dialog } from "./Dialog";

export function useUnsavedGuard(isDirty: boolean) {
  const [repeatFn, setRepeatFn] = useState<(() => void) | null>(null);
  const [confirmedDiscard, setConfirmedDiscard] = useState(false);

  const disablePrevention = usePreventRemove(
    isDirty && !confirmedDiscard,
    ({ repeat }) => {
      setRepeatFn(() => repeat);
    },
  );

  const dialog = (
    <Dialog
      visible={repeatFn !== null}
      title="Discard changes?"
      message="You have unsaved edits on this form."
      onDismiss={() => setRepeatFn(null)}
      actions={[
        {
          label: "Discard",
          variant: "danger",
          onPress: () => {
            const repeat = repeatFn;
            setRepeatFn(null);
            setConfirmedDiscard(true);
            repeat?.();
          },
        },
        {
          label: "Keep editing",
          variant: "outline",
          onPress: () => setRepeatFn(null),
        },
      ]}
    />
  );

  return { disablePrevention, dialog };
}
