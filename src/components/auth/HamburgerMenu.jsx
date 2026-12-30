import React, { useState } from 'react';
import { Menu, ActionIcon, Text } from '@mantine/core';
import { IconHome, IconGolf, IconEdit, IconLogin, IconLogout, IconMenu2 } from '@tabler/icons-react';
import { useAuth } from './AuthProvider';
import { useRouter } from 'next/router';
import classes from '../../styles/toolbar.module.css';

export const HamburgerMenu = () => {
  const { user, logout, isAuthenticated, loading } = useAuth();
  const router = useRouter();
  const [menuOpened, setMenuOpened] = useState(false);

  // Wait until we know who's signed in, so the wrong menu never flashes up
  if (loading) {
    return null;
  }

  // Handle the logout process
  const handleLogout = () => {
    logout();
    setMenuOpened(false);
  };

  // Extract user name from user metadata (Google provides full_name)
  const displayName = user?.user_metadata?.full_name || user?.email;

  return (
    <Menu
      opened={menuOpened}
      onChange={setMenuOpened}
      position="bottom-end"
      width={isAuthenticated ? 220 : 180}
      shadow="md"
      radius="md"
      withinPortal
      classNames={{
        dropdown: `${classes.dropdown} ${isAuthenticated ? classes.menuDropdown : classes.menuDropdownPlain}`,
        item: classes.menuItem,
        divider: classes.menuDivider,
      }}
    >
      <Menu.Target>
        <ActionIcon size={36} radius="xl" variant="default" aria-label="Menu" className={classes.trigger}>
          <IconMenu2 size={18} color="var(--mantine-color-kfGreen-6)" />
        </ActionIcon>
      </Menu.Target>

      <Menu.Dropdown>
        {isAuthenticated ? (
          <>
            <div className={classes.menuUser}>
              <Text size="xs" fw={500} c="dimmed">Signed in as</Text>
              <Text size="sm" fw={500} truncate>
                {displayName}
              </Text>
            </div>

            <Menu.Divider />

            <Menu.Item leftSection={<IconHome size={16} />} onClick={() => router.push('/')}>
              Home
            </Menu.Item>

            <Menu.Item leftSection={<IconGolf size={16} />} onClick={() => router.push('/my-courses')}>
              Played Courses
            </Menu.Item>

            <Menu.Item leftSection={<IconEdit size={16} />} onClick={() => router.push('/activity')}>
              Activity
            </Menu.Item>

            <Menu.Divider />

            <Menu.Item leftSection={<IconLogout size={16} />} onClick={handleLogout}>
              Sign Out
            </Menu.Item>
          </>
        ) : (
          <>
            <Menu.Item leftSection={<IconHome size={16} />} onClick={() => router.push('/')}>
              Home
            </Menu.Item>

            <Menu.Item leftSection={<IconLogin size={16} />} onClick={() => router.push('/login')}>
              Sign In
            </Menu.Item>
          </>
        )}
      </Menu.Dropdown>
    </Menu>
  );
};
