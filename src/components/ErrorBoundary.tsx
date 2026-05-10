import React, {Component, ErrorInfo, ReactNode} from 'react';
import {ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';

export interface ErrorBoundaryProps {
  children: ReactNode;
  /** Render override; receives the captured error and a reset callback. */
  fallback?: (error: Error, reset: () => void) => ReactNode;
  /** Optional sink called whenever an error is captured. */
  onCaught?: (error: Error, info: ErrorInfo) => void;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/**
 * React error boundary. Catches uncaught errors in the component tree so
 * the app shows a recovery UI instead of crashing to a blank screen.
 *
 * Cannot catch:
 *   - errors thrown in async code outside React lifecycle
 *   - errors in event handlers (use try/catch there)
 *   - errors in this boundary itself
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {error: null};

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {error};
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {

    console.error('[ErrorBoundary]', error, info.componentStack);
    this.props.onCaught?.(error, info);
  }

  reset = (): void => {
    this.setState({error: null});
  };

  render(): ReactNode {
    if (this.state.error) {
      if (this.props.fallback) {
        return this.props.fallback(this.state.error, this.reset);
      }
      return <DefaultFallback error={this.state.error} reset={this.reset} />;
    }
    return this.props.children;
  }
}

function DefaultFallback({error, reset}: {error: Error; reset: () => void}): React.JSX.Element {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Something went wrong</Text>
      <Text style={styles.subtitle}>
        Codex hit an unexpected error. You can try again or report it.
      </Text>
      <ScrollView style={styles.details}>
        <Text style={styles.errorName}>{error.name}</Text>
        <Text style={styles.errorMessage}>{error.message}</Text>
        {error.stack ? (
          <Text style={styles.stack}>{error.stack}</Text>
        ) : null}
      </ScrollView>
      <TouchableOpacity onPress={reset} style={styles.button} accessibilityRole="button">
        <Text style={styles.buttonText}>Try again</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1E1E1E',
    padding: 24,
    paddingTop: 64,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 8,
  },
  subtitle: {
    color: '#9B9BA1',
    fontSize: 14,
    marginBottom: 16,
  },
  details: {
    flex: 1,
    backgroundColor: '#2D2D2D',
    borderRadius: 10,
    padding: 12,
  },
  errorName: {
    color: '#F48771',
    fontSize: 13,
    fontFamily: 'Menlo',
    marginBottom: 4,
  },
  errorMessage: {
    color: '#FFFFFF',
    fontSize: 13,
    fontFamily: 'Menlo',
    marginBottom: 12,
  },
  stack: {
    color: '#9B9BA1',
    fontSize: 11,
    fontFamily: 'Menlo',
  },
  button: {
    marginTop: 16,
    backgroundColor: '#0A84FF',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
});
