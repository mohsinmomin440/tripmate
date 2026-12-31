import * as Crypto from "expo-crypto";
import { useRouter } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";
import {
  AppText,
  Avatar,
  Button,
  Card,
  EmptyState,
  Icon,
  IconButton,
  useToast,
  useTabBarSpace,
} from "../../components";
import {
  balanceSentence,
  formatMinor,
  groupExpenses,
  tripExpenseTotal,
} from "../../core/expenses";
import { balances, settle, type Transfer } from "../../core/money";
import type { Rows } from "../../core/rows";
import { formatFullDate, localTodayIso } from "../../core/trips";
import { colors, fonts, radius, spacing } from "../../theme";
import { useRows, useStore } from "../session";
import { useTripContext } from "../trips/TripContext";

const SUMMARY_LOOK = {
  good: { icon: "trending-up", color: colors.good },
  danger: { icon: "trending-down", color: colors.danger },
  neutral: { icon: "check-circle-outline", color: colors.ink },
} as const;

export function ExpensesScreen() {
  const tabBarSpace = useTabBarSpace();
  const router = useRouter();
  const toast = useToast();
  const store = useStore();
  const { trip, myPersonId } = useTripContext();
  const expenses = useRows("expenses", trip.id);
  const people = useRows("people", trip.id);

  const nameById = new Map(people.map((p) => [p.id, p.name]));
  const personName = (id: string) => nameById.get(id) ?? "Someone";

  const totalMinor = tripExpenseTotal(expenses);
  const balanceMap = balances(expenses);
  const myBalance = myPersonId ? (balanceMap[myPersonId] ?? 0) : 0;
  const mySummary = balanceSentence(myBalance, trip.currency);
  const transfers = settle(balanceMap);
  const { expenseGroups, payments } = groupExpenses(expenses);

  function openAddExpense() {
    router.push({
      pathname: "/expense/edit",
      params: { tripId: trip.id },
    });
  }

  function openEditExpense(expenseId: string) {
    router.push({
      pathname: "/expense/edit",
      params: { tripId: trip.id, expenseId },
    });
  }

  function markAsPaid(transfer: Transfer) {
    const fromName = personName(transfer.from);
    const toName = personName(transfer.to);
    const payment: Rows["expenses"] = {
      id: Crypto.randomUUID(),
      trip_id: trip.id,
      kind: "payment",
      title: `${fromName} paid ${toName}`,
      amount: transfer.amount,
      paid_by: transfer.from,
      split: { [transfer.to]: transfer.amount },
      spent_on: localTodayIso(),
      deleted_at: null,
    };
    store.batch(() => {
      store.save("expenses", payment);
    });
    toast.show(
      `Recorded ${formatMinor(transfer.amount, trip.currency)} payment.`,
      {
        undo: () => {
          const current = store.get("expenses", payment.id)?.data ?? payment;
          store.batch(() => {
            store.save("expenses", {
              ...current,
              deleted_at: new Date().toISOString(),
            });
          });
        },
      },
    );
  }

  function deletePayment(payment: Rows["expenses"]) {
    const latest = store.get("expenses", payment.id)?.data ?? payment;
    const deletedAt = new Date().toISOString();
    store.batch(() => {
      store.save("expenses", { ...latest, deleted_at: deletedAt });
    });
    toast.show(`Removed payment "${latest.title}".`, {
      undo: () => {
        const current = store.get("expenses", payment.id)?.data ?? latest;
        store.batch(() => {
          store.save("expenses", { ...current, deleted_at: null });
        });
      },
    });
  }

  if (expenseGroups.length === 0 && payments.length === 0) {
    return (
      <View style={styles.root}>
        <View style={styles.emptyWrap}>
          <EmptyState
            icon="account-balance-wallet"
            title="No expenses yet"
            message={`Add shared expenses in ${trip.currency} to track balances and settle up.`}
            actionLabel="Add expense"
            onAction={openAddExpense}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={styles.summary}>
        <View>
          <AppText variant="subhead" color={colors.boardFaint}>
            Trip total
          </AppText>
          <AppText variant="display" color={colors.onAccent}>
            {formatMinor(totalMinor, trip.currency)}
          </AppText>
        </View>
        {myPersonId ? (
          <View style={styles.balance}>
            <Icon
              name={SUMMARY_LOOK[mySummary.tone].icon}
              size={18}
              color={SUMMARY_LOOK[mySummary.tone].color}
            />
            <AppText
              variant="headline"
              color={SUMMARY_LOOK[mySummary.tone].color}
            >
              {mySummary.text}
            </AppText>
          </View>
        ) : null}
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.section}>
          <AppText variant="headline" style={styles.sectionTitle}>
            Settle up
          </AppText>
          {transfers.length === 0 ? (
            <Card>
              <View style={styles.settledRow}>
                <Icon name="check-circle" size={20} color={colors.good} />
                <AppText variant="body" color={colors.good}>
                  All settled up — nobody owes anything
                </AppText>
              </View>
            </Card>
          ) : (
            <View style={styles.stack}>
              {transfers.map((transfer) => (
                <Card
                  key={`${transfer.from}-${transfer.to}`}
                  style={styles.transferCard}
                >
                  <View style={styles.transferTop}>
                    <Avatar name={personName(transfer.from)} size={36} />
                    <View style={styles.transferInfo}>
                      <AppText variant="body" numberOfLines={2}>
                        <AppText variant="headline">
                          {personName(transfer.from)}
                        </AppText>{" "}
                        pays{" "}
                        <AppText variant="headline">
                          {personName(transfer.to)}
                        </AppText>
                      </AppText>
                      <AppText variant="title" color={colors.board}>
                        {formatMinor(transfer.amount, trip.currency)}
                      </AppText>
                    </View>
                  </View>
                  <Button
                    title="Mark as paid"
                    variant="outline"
                    icon="check"
                    onPress={() => markAsPaid(transfer)}
                  />
                </Card>
              ))}
            </View>
          )}
        </View>

        {expenseGroups.length > 0 ? (
          <View style={styles.section}>
            <AppText variant="headline" style={styles.sectionTitle}>
              Expenses
            </AppText>
            {expenseGroups.map((group) => (
              <View key={group.date} style={styles.dateGroup}>
                <AppText variant="caption" color={colors.muted}>
                  {formatFullDate(group.date)}
                </AppText>
                <View style={styles.stack}>
                  {group.items.map((item) => {
                    const myShare = myPersonId
                      ? (item.split[myPersonId] ?? 0)
                      : 0;
                    return (
                      <Card
                        key={item.id}
                        onPress={() => openEditExpense(item.id)}
                        accessibilityLabel={`${item.title}, ${formatMinor(item.amount, trip.currency)}, paid by ${personName(item.paid_by)}`}
                      >
                        <View style={styles.expenseRow}>
                          <View style={styles.expenseInfo}>
                            <AppText variant="headline" numberOfLines={2}>
                              {item.title}
                            </AppText>
                            <AppText variant="caption" color={colors.muted}>
                              Paid by {personName(item.paid_by)}
                              {myPersonId
                                ? myShare > 0
                                  ? ` · Your share ${formatMinor(myShare, trip.currency)}`
                                  : " · Not in split"
                                : ""}
                            </AppText>
                          </View>
                          <AppText variant="headline">
                            {formatMinor(item.amount, trip.currency)}
                          </AppText>
                        </View>
                      </Card>
                    );
                  })}
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {payments.length > 0 ? (
          <View style={styles.section}>
            <AppText variant="headline" style={styles.sectionTitle}>
              Payments recorded
            </AppText>
            <View style={styles.stack}>
              {payments.map((payment) => (
                <Card key={payment.id}>
                  <View style={styles.paymentRow}>
                    <View style={styles.expenseInfo}>
                      <AppText variant="headline" numberOfLines={2}>
                        {payment.title}
                      </AppText>
                      <AppText variant="caption" color={colors.muted}>
                        {`${formatFullDate(payment.spent_on)} · ${formatMinor(payment.amount, trip.currency)}`}
                      </AppText>
                    </View>
                    <IconButton
                      icon="delete-outline"
                      accessibilityLabel={`Remove payment ${payment.title}`}
                      onPress={() => deletePayment(payment)}
                      color={colors.danger}
                    />
                  </View>
                </Card>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: tabBarSpace }]}>
        <Button title="Add expense" icon="add" onPress={openAddExpense} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.page,
  },
  emptyWrap: {
    flex: 1,
    justifyContent: "center",
  },
  scrollContent: {
    padding: spacing.base,
    gap: spacing.lg,
    paddingBottom: spacing.xl,
  },
  summary: {
    backgroundColor: colors.boardDeep, // the header gradient ends in this colour
    paddingHorizontal: spacing.base,
    paddingBottom: spacing.base,
    gap: spacing.md,
  },
  balance: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  section: {
    gap: spacing.sm,
  },
  sectionTitle: {
    fontFamily: fonts.bold,
  },
  settledRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  stack: {
    gap: spacing.sm,
  },
  transferCard: {
    gap: spacing.md,
  },
  transferTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  transferInfo: {
    flex: 1,
    gap: 2,
  },
  dateGroup: {
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  expenseRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  expenseInfo: {
    flex: 1,
    gap: 2,
  },
  paymentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  footer: {
    backgroundColor: colors.page,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
  },
});
