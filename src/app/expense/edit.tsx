import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { EmptyState, ScreenHeader } from "../../components";
import { ExpenseForm } from "../../features/expenses/ExpenseForm";
import { useOptionalStore, useRows } from "../../features/session";
import { colors } from "../../theme";

export default function EditExpenseScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    tripId?: string;
    expenseId?: string;
  }>();
  const store = useOptionalStore();
  const trips = useRows("trips");
  const expenses = useRows("expenses", params.tripId);

  if (!store) return <Redirect href="/" />;

  const trip = trips.find((t) => t.id === params.tripId);
  if (!trip) {
    return (
      <View style={styles.root}>
        <ScreenHeader title="Expense" onBack={() => router.replace("/")} />
        <View style={styles.center}>
          <EmptyState
            icon="account-balance-wallet"
            title="Trip not found"
            actionLabel="Back to trips"
            onAction={() => router.replace("/")}
          />
        </View>
      </View>
    );
  }

  const expense = params.expenseId
    ? expenses.find((e) => e.id === params.expenseId)
    : undefined;

  if (params.expenseId && !expense) {
    return (
      <View style={styles.root}>
        <ScreenHeader title="Expense" onBack={() => router.back()} />
        <View style={styles.center}>
          <EmptyState
            icon="account-balance-wallet"
            title="Expense not found"
            actionLabel="Go back"
            onAction={() => router.back()}
          />
        </View>
      </View>
    );
  }

  return <ExpenseForm trip={trip} expense={expense} />;
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.page,
  },
  center: {
    flex: 1,
    justifyContent: "center",
  },
});
