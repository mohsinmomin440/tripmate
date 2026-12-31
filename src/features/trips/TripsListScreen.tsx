import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  SectionList,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AppText,
  Button,
  Dialog,
  EmptyState,
  Icon,
  IconButton,
  ScreenHeader,
  useToast,
} from "../../components";
import type { Rows } from "../../core/rows";
import { syncStatusText } from "../../core/syncMessages";
import { localTodayIso, sortTrips, type TripStatus } from "../../core/trips";
import { colors, fonts, radius, spacing } from "../../theme";
import { useRows, useSession } from "../session";
import { useStoreQueueCounts, useSync } from "../sync";
import { TripCard } from "./TripCard";

type Section = {
  title: string;
  status: TripStatus;
  data: Rows["trips"][];
};

export function TripsListScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const {
    mode,
    userName,
    pendingImportCount,
    pendingInviteCode,
    confirmImportGuestTrips,
    declineImportGuestTrips,
    setPendingInviteCode,
  } = useSession();
  const { syncing, isOnline, syncNow } = useSync();
  const counts = useStoreQueueCounts();
  const trips = useRows("trips");
  const todayIso = localTodayIso();
  const [pullRefreshing, setPullRefreshing] = useState(false);

  useEffect(() => {
    if (mode !== "user" || !pendingInviteCode || pendingImportCount > 0) return;
    const code = pendingInviteCode;
    setPendingInviteCode(null);
    router.push({ pathname: "/join/[code]", params: { code } });
  }, [
    mode,
    pendingInviteCode,
    pendingImportCount,
    router,
    setPendingInviteCode,
  ]);

  const grouped = sortTrips(trips, todayIso);
  const sections: Section[] = [
    ...(grouped.current.length
      ? [
          {
            title: "Happening now",
            status: "current" as const,
            data: grouped.current,
          },
        ]
      : []),
    ...(grouped.upcoming.length
      ? [
          {
            title: "Upcoming",
            status: "upcoming" as const,
            data: grouped.upcoming,
          },
        ]
      : []),
    ...(grouped.past.length
      ? [{ title: "Past", status: "past" as const, data: grouped.past }]
      : []),
  ];

  const statusLabel = syncStatusText({
    mode,
    isOnline,
    syncing,
    waitingCount: counts.waiting,
    failedCount: counts.failed,
  });

  const subtitle =
    mode === "user"
      ? userName
        ? `${userName} · ${statusLabel}`
        : statusLabel
      : `Guest · ${statusLabel}`;

  async function handleRefresh() {
    setPullRefreshing(true);
    try {
      await syncNow();
    } finally {
      setPullRefreshing(false);
    }
  }

  return (
    <View style={styles.root}>
      <ScreenHeader
        title="Trips"
        plain
        subtitle={subtitle}
        right={
          <View style={styles.headerActions}>
            <IconButton
              icon="group-add"
              accessibilityLabel="Join trip"
              onPress={() =>
                router.push({
                  pathname: "/join/[code]",
                  params: { code: "enter" },
                })
              }
            />
            <IconButton
              icon="settings"
              accessibilityLabel="Settings"
              onPress={() => router.push("/settings")}
            />
          </View>
        }
      />

      {mode === "user" && counts.failed > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Review failed changes in Settings"
          onPress={() => router.push("/settings")}
          style={({ pressed }) => [
            styles.failedBanner,
            pressed && styles.bannerPressed,
          ]}
        >
          <Icon name="error-outline" size={20} color={colors.danger} />
          <AppText
            variant="subhead"
            color={colors.danger}
            style={styles.failedText}
          >
            {statusLabel}. Review in Settings
          </AppText>
          <Icon name="chevron-right" size={20} color={colors.danger} />
        </Pressable>
      ) : null}

      {trips.length === 0 ? (
        <ScrollView
          contentContainerStyle={styles.emptyWrap}
          refreshControl={
            <RefreshControl
              refreshing={pullRefreshing}
              onRefresh={handleRefresh}
              colors={[colors.board]}
              tintColor={colors.board}
            />
          }
        >
          <EmptyState
            icon="luggage"
            title="No trips yet"
            message="Create a trip to plan each day, map stops, and share expenses."
            actionLabel="New trip"
            onAction={() => router.push("/trip/new")}
          />
        </ScrollView>
      ) : (
        <>
          <SectionList
            sections={sections}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            stickySectionHeadersEnabled={false}
            refreshControl={
              <RefreshControl
                refreshing={pullRefreshing}
                onRefresh={handleRefresh}
                colors={[colors.board]}
                tintColor={colors.board}
              />
            }
            ItemSeparatorComponent={() => <View style={styles.gap} />}
            renderSectionHeader={({ section }) => (
              <AppText variant="headline" style={styles.sectionHeader}>
                {section.title}
              </AppText>
            )}
            renderItem={({ item, section }) => (
              <TripCard
                trip={item}
                status={section.status}
                todayIso={todayIso}
                onPress={() =>
                  router.push({
                    pathname: "/trip/[id]",
                    params: { id: item.id },
                  })
                }
              />
            )}
          />
          <View
            style={[
              styles.footer,
              { paddingBottom: Math.max(insets.bottom, spacing.base) },
            ]}
          >
            <Button
              title="New trip"
              icon="add"
              onPress={() => router.push("/trip/new")}
            />
          </View>
        </>
      )}

      <Dialog
        visible={pendingImportCount > 0}
        title="Move guest trips?"
        message={`Move your ${pendingImportCount} ${pendingImportCount === 1 ? "trip" : "trips"} into this account?`}
        onDismiss={declineImportGuestTrips}
        actions={[
          {
            label: "Move trips",
            variant: "main",
            onPress: () => {
              const moved = confirmImportGuestTrips();
              toast.show(
                moved === 1
                  ? "Moved 1 trip into your account."
                  : `Moved ${moved} trips into your account.`,
              );
              void syncNow();
            },
          },
          {
            label: "Keep in guest mode",
            variant: "outline",
            onPress: declineImportGuestTrips,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.page,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
  },
  failedBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginHorizontal: spacing.base,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.card,
  },
  bannerPressed: {
    opacity: 0.85,
  },
  failedText: {
    flex: 1,
    fontFamily: fonts.semiBold,
  },
  emptyWrap: {
    flexGrow: 1,
    justifyContent: "center",
  },
  listContent: {
    padding: spacing.base,
    paddingBottom: spacing.xl,
  },
  sectionHeader: {
    fontFamily: fonts.bold,
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
  },
  gap: {
    height: spacing.md,
  },
  footer: {
    backgroundColor: colors.page,
    paddingHorizontal: spacing.base,
    paddingTop: spacing.md,
  },
});
