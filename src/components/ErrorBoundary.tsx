import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Alert, Button, Center, Container, Group, Paper, Stack, Text, Title } from '@mantine/core';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error details remain suppressed from the UI to avoid leaking sensitive context.
  }

  private handleReset = () => {
    this.setState({ hasError: false });
    if (typeof window !== 'undefined') {
      window.location.assign('/map');
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <Center mih="100vh" px="md">
          <Container size={480} w="100%" p={0}>
            <Paper withBorder shadow="sm" p="xl" radius="md">
              <Stack gap="md">
                <Title order={2}>Something went wrong</Title>
                <Alert color="red" variant="light" role="alert" aria-live="assertive">
                  <Text size="sm">
                    An unexpected error occurred while rendering this view.
                  </Text>
                </Alert>
                <Group justify="flex-end">
                  <Button onClick={this.handleReset}>Return to Warehouse Map</Button>
                </Group>
              </Stack>
            </Paper>
          </Container>
        </Center>
      );
    }

    return this.props.children;
  }
}
