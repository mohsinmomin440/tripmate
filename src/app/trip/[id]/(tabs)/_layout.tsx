import { Tabs, useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import {
  FloatingTabBar,
  Icon,
  IconButton,
  ScreenHeader,
  type IconName,
} from "../../../../components";
import { formatDateRange } from "../../../../core/trips";
import { useTripContext } from "../../../../features/trips/TripContext";
import { colors } from "../../../../theme";

function TabIcon({ name, focused }: { name: IconName; focused: boolean }) {
  return (
    <Icon name={name} size={23} color={focused ? colors.ink : colors.muted} />
  );
}

export default function TripTabsLayout() {
  const router = useRouter();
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
        tabBar={(props) => <FloatingTabBar {...props} />}
        screenOptions={{ headerShown: false, animation: "none" }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "Plan",
            tabBarIcon: ({ focused }) => (
              <TabIcon name="event" focused={focused} />
            ),
          }}
        />
        <Tabs.Screen
          name="map"
          options={{
            title: "Map",
            tabBarIcon: ({ focused }) => (
              <TabIcon name="map" focused={focused} />
            ),
          }}
        />
        <Tabs.Screen
          name="expenses"
          options={{
            title: "Expenses",
            tabBarIcon: ({ focused }) => (
              <TabIcon name="account-balance-wallet" focused={focused} />
            ),
          }}
        />
        <Tabs.Screen
          name="people"
          options={{
            title: "People",
            tabBarIcon: ({ focused }) => (
              <TabIcon
                name={focused ? "people" : "people-outline"}
                focused={focused}
              />
            ),
          }}
        />
      </Tabs>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.page,
  },
});
