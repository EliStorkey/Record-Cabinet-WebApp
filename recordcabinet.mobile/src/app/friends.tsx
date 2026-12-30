import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/profile-parts';
import { EmptyState, ErrorNote, IconButton, SearchBox, SmallButton, Txt } from '@/components/ui';
import { friends, type Friend, type UserSearchResult } from '@/lib/api';
import { useFriends } from '@/lib/friends';
import { colors, gutter } from '@/lib/theme';

const openShelf = (userName: string) =>
  router.push({ pathname: '/friend/[userName]', params: { userName } });

export default function Friends() {
  const { overview, loading, error: loadError, refresh } = useFriends();
  // Set when opened from the "find friends" button rather than the friend count
  const { find } = useLocalSearchParams<{ find?: string }>();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<UserSearchResult[] | null>(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Requests can arrive while the app is open, so check whenever this screen is shown
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const term = query.trim();
  useEffect(() => {
    if (!term) return;
    let ignore = false;
    const timer = setTimeout(() => {
      friends
        .search(term)
        .then((found) => !ignore && setResults(found))
        .catch((e: Error) => !ignore && setError(e.message));
    }, 350);
    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [term]);

  function changeQuery(text: string) {
    setQuery(text);
    if (text.trim() === term) return;
    setResults(null);
    setError('');
  }

  async function pullToRefresh() {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  }

  async function act(userId: string, action: () => Promise<unknown>) {
    setBusyId(userId);
    setError('');
    try {
      await action();
      await Promise.all([refresh(), term ? friends.search(term).then(setResults) : null]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  const accept = (userId: string) => act(userId, () => friends.accept(userId));
  const remove = (userId: string) => act(userId, () => friends.remove(userId));

  function confirmRemove(friend: Friend) {
    Alert.alert(`Remove ${friend.displayName}?`, 'You can send them a new request later.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => remove(friend.userId) },
    ]);
  }

  const { incomingRequests, outgoingRequests } = overview;
  const nobody = overview.friends.length + incomingRequests.length + outgoingRequests.length === 0;

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <View style={styles.bar}>
        <IconButton icon="chevron-back" label="Back" onPress={() => router.back()} />
        <Txt variant="title">Friends</Txt>
      </View>
      <View style={{ paddingHorizontal: gutter, gap: 14, paddingTop: 6, paddingBottom: 12 }}>
        <SearchBox
          autoFocus={!!find}
          placeholder="Find collectors by name"
          autoCapitalize="none"
          value={query}
          onChangeText={changeQuery}
          onClear={() => changeQuery('')}
        />
        {!!(error || loadError) && (
          <ErrorNote message={error || loadError!} onRetry={error ? undefined : pullToRefresh} />
        )}
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: insets.bottom + 32, gap: 26 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={pullToRefresh}
            tintColor={colors.text}
            colors={[colors.accent]}
            progressBackgroundColor={colors.elevated}
          />
        }
      >
        {term ? (
          results === null ? (
            !error && <ActivityIndicator color={colors.text} style={{ marginTop: 40 }} />
          ) : results.length === 0 ? (
            <EmptyState icon="people-outline" title="Nobody found" body="Check the spelling, or try their username." />
          ) : (
            <View>
              {results.map((user) => (
                <PersonRow key={user.userId} person={user} onPress={user.canViewShelf ? () => openShelf(user.userName) : undefined}>
                  <SearchAction
                    user={user}
                    busy={busyId === user.userId}
                    onAdd={() => act(user.userId, () => friends.request(user.userName))}
                    onAccept={() => accept(user.userId)}
                  />
                </PersonRow>
              ))}
            </View>
          )
        ) : loading ? (
          <ActivityIndicator color={colors.text} style={{ marginTop: 40 }} />
        ) : nobody ? (
          !loadError && (
            <EmptyState
              icon="people-outline"
              title="Better with friends"
              body="Find other collectors to flick through their crates and see what they're hunting for."
            />
          )
        ) : (
          <>
            <Section title="Friend requests" people={incomingRequests}>
              {(person) => (
                <>
                  <SmallButton label="Accept" busy={busyId === person.userId} onPress={() => accept(person.userId)} />
                  <IconButton
                    icon="close"
                    label={`Decline ${person.displayName}`}
                    color={colors.textSecondary}
                    onPress={() => remove(person.userId)}
                  />
                </>
              )}
            </Section>
            <Section title="Your friends" people={overview.friends} onPress={(person) => openShelf(person.userName)}>
              {(person) => (
                <IconButton
                  icon="ellipsis-horizontal"
                  label={`Remove ${person.displayName}`}
                  color={colors.textSecondary}
                  onPress={() => confirmRemove(person)}
                />
              )}
            </Section>
            <Section title="Waiting for a reply" people={outgoingRequests}>
              {(person) => (
                <SmallButton
                  outline
                  label="Cancel"
                  busy={busyId === person.userId}
                  onPress={() => remove(person.userId)}
                />
              )}
            </Section>
          </>
        )}
      </ScrollView>
    </View>
  );
}

function SearchAction({
  user,
  busy,
  onAdd,
  onAccept,
}: {
  user: UserSearchResult;
  busy: boolean;
  onAdd: () => void;
  onAccept: () => void;
}) {
  switch (user.relationStatus) {
    case 'None':
      return <SmallButton label="Add" busy={busy} onPress={onAdd} />;
    case 'PendingReceived':
      return <SmallButton label="Accept" busy={busy} onPress={onAccept} />;
    default:
      return (
        <Txt variant="small" color={colors.textSecondary}>
          {user.relationStatus === 'Friends' ? 'Friends' : 'Requested'}
        </Txt>
      );
  }
}

function Section({
  title,
  people,
  onPress,
  children,
}: {
  title: string;
  people: Friend[];
  onPress?: (person: Friend) => void;
  children: (person: Friend) => ReactNode;
}) {
  if (people.length === 0) return null;
  return (
    <View style={{ gap: 8 }}>
      <Txt variant="title">{title}</Txt>
      {people.map((person) => (
        <PersonRow key={person.userId} person={person} onPress={onPress && (() => onPress(person))}>
          {children(person)}
        </PersonRow>
      ))}
    </View>
  );
}

function PersonRow({
  person,
  onPress,
  children,
}: {
  person: { userName: string; displayName: string };
  onPress?: () => void;
  children: ReactNode;
}) {
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={onPress && `See ${person.displayName}'s cabinet`}
        disabled={!onPress}
        onPress={onPress}
        style={({ pressed }) => [styles.person, pressed && { opacity: 0.65 }]}
      >
        <Avatar name={person.displayName} size={52} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt variant="strong" numberOfLines={1}>
            {person.displayName}
          </Txt>
          <Txt variant="small" color={colors.textSecondary} numberOfLines={1}>
            @{person.userName}
          </Txt>
        </View>
      </Pressable>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  person: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 7 },
});
