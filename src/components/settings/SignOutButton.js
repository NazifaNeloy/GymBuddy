import { useAuthStore } from '../../store/authStore';
import { useSyncStore } from '../../store/syncStore';
import { confirmAction } from '../../utils/confirm';
import { plural } from '../../utils/format';
import { Button } from '../ui/Button';

/** Signs out after asking. Signing out clears this phone's data, so unsynced changes are called out. */
export function SignOutButton({ style }) {
  const pending = useAuthStore((s) => s.pending);
  const signOut = useAuthStore((s) => s.signOut);
  const pendingCount = useSyncStore((s) => s.pendingCount);

  async function handlePress() {
    const confirmed = await confirmAction({
      title: 'Sign out?',
      message:
        pendingCount > 0
          ? `${plural(pendingCount, 'change')} ${pendingCount === 1 ? "hasn't" : "haven't"} synced yet and will be lost if you sign out.`
          : 'You can sign back in at any time to see your workouts.',
      confirmLabel: 'Sign out',
      destructive: true,
    });
    if (confirmed) await signOut();
  }

  return (
    <Button
      title="Sign out"
      variant="secondary"
      loading={pending === 'signOut'}
      onPress={handlePress}
      style={style}
      testID="sign-out"
    />
  );
}
