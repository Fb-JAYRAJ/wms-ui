import {
  AppShell,
  Badge,
  Burger,
  Button,
  Group,
  NavLink,
  Stack,
  Text,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { getNavItemsForRole } from '../auth/roles';

export function AppShellLayout() {
  const [opened, { toggle, close }] = useDisclosure(false);
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const navItems = getNavItemsForRole(user?.role);

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <AppShell
      header={{ height: 60 }}
      navbar={{
        width: 240,
        breakpoint: 'sm',
        collapsed: { mobile: !opened },
      }}
      padding="md"
    >
      <AppShell.Header px={{ base: 'xs', sm: 'md' }}>
        <Group h="100%" justify="space-between" wrap="nowrap" gap="xs">
          <Group gap="xs" wrap="nowrap" miw={0}>
            <Burger
              opened={opened}
              onClick={toggle}
              hiddenFrom="sm"
              size="sm"
              aria-label="Toggle navigation"
              style={{ flexShrink: 0 }}
            />
            <Text fw={700} fz={{ base: 'sm', sm: 'lg' }} truncate="end">
              WMS Console
            </Text>
          </Group>

          <Group gap={6} wrap="nowrap" miw={0}>
            {user ? (
              <>
                <Text
                  size="sm"
                  fw={500}
                  truncate="end"
                  miw={0}
                  data-testid="header-username"
                >
                  {user.username}
                </Text>
                <Badge
                  variant="light"
                  tt="capitalize"
                  data-testid="header-role"
                  style={{ flexShrink: 0 }}
                >
                  {user.role}
                </Badge>
              </>
            ) : null}
            <Button
              variant="subtle"
              size="xs"
              data-testid="logout-button"
              onClick={handleLogout}
              style={{ flexShrink: 0 }}
            >
              Logout
            </Button>
          </Group>
        </Group>
      </AppShell.Header>

      <AppShell.Navbar p="md">
        <Stack gap={4} component="nav" aria-label="Main navigation">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              component={Link}
              to={item.path}
              label={item.label}
              active={location.pathname === item.path}
              data-testid={`nav-${item.path.slice(1)}`}
              onClick={close}
            />
          ))}
        </Stack>
      </AppShell.Navbar>

      <AppShell.Main>
        <Outlet />
      </AppShell.Main>
    </AppShell>
  );
}
