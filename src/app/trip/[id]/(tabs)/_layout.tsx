import { Tabs, useRouter } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Icon,
  IconButton,
  ScreenHeader,
  type IconName,
} from "../../../../components";
import { formatDateRange } from "../../../../core/trips";
import { useTripContext } from "../../../../features/trips/TripContext";
import { colors, fonts, gradients, radius, sizes } from "../../../../theme";

function TabIcon({ name, focused }: { name: IconName; focused: boolean }) {
  return (
    <View style={[styles.tabIcon, focused && styles.tabIconActive]}>
      <Icon name={name} size={24} color={focused ? colors.ink : colors.muted} />
    </View>
  );
}

export default function TripTabsLayout() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { trip, isOwner } = useTripContext();

  return (
    <View style={styles.root}>
      <ScreenHeader
        title={trip.name}
        subtitle={
          trip.destination
            ? `${trip.destination} · ${formatDateRange(trip.start_date, trip.end_date)}`
            : formatDateRange(trip.start_date, trip.end_date)
        }
        onBack={() => router.navigate("/")}
        right={
          isOwner ? (
            <IconButton
              icon="edit"
              onBoard
              accessibilityLabel="Edit trip"
              onPress={() =>
                router.push({
                  pathname: "/trip/[id]/edit",
                  params: { id: trip.id },
                })
              }
            />
          ) : undefined
        }
      />

      <Tabs
        screenOptions={{
          headerShown: false,
          animation: "none",
          tabBarActiveTintColor: colors.ink,
          tabBarInactiveTintColor: colors.muted,
          tabBarLabel: ({ color, children }) => (
            <Text
              maxFontSizeMultiplier={1.3}
              numberOfLines={1}
              style={{
                color,
                fontFamily: fonts.semiBold,
                fontSize: sizes.xs,
              }}
            >
              {children}
            </Text>
          ),
          tabBarStyle: {
            backgroundColor: colors.surface,
            borderTopWidth: 0,
            height: 66 + insets.bottom,
            paddingBottom: insets.bottom > 0 ? insets.bottom : 8,
            paddingTop: 6,
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "Plan",
            tabBarIcon: ({ focused }) => (
              <TabIcon name={"event"} focused={focused} />
            ),
          }}
        />
        <Tabs.Screen
          name="map"
          options={{
            title: "Map",
            tabBarIcon: ({ focused }) => (
              <TabIcon name={"map"} focused={focused} />
            ),
          }}
        />
        <Tabs.Screen
          name="expenses"
          options={{
            title: "Expenses",
            tabBarIcon: ({ focused }) => (
              <TabIcon name={"account-balance-wallet"} focused={focused} />
            ),
          }}
        />
        <Tabs.Screen
          name="people"
          options={{
            title: "People",
            tabBarIcon: ({ focused }) => (
              <TabIcon name={"group"} focused={focused} />
            ),
          }}
        />
      </Tabs>
    </View>
  );
}

const styles = StyleSheet.create({
  tabIcon: {
    width: 56,
    height: 30,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  tabIconActive: {
    backgroundImage: gradients.action,
  },
  root: {
    flex: 1,
    backgroundColor: colors.page,
  },
});
