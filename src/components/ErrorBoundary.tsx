import { Component, type ErrorInfo, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { colors, spacing } from "../theme";
import { ErrorState } from "./ErrorState";

type Props = { children: ReactNode };
type State = { error: Error | null };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error UI offers recovery via Try again.
  }

  render() {
    if (this.state.error) {
      return (
        <View style={styles.root}>
          <ErrorState
            title="Something went wrong"
            message={this.state.error.message || "Unexpected error"}
            retryLabel="Try again"
            onRetry={() => this.setState({ error: null })}
          />
        </View>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.page,
    justifyContent: "center",
    padding: spacing.base,
  },
});
