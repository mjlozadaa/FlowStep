import { StyleSheet, Text, View } from 'react-native';

interface WeeklyProgressItem {
  week_start: string;
  minutes_spent: number;
  completed_estimated_minutes: number;
  planned_estimated_minutes: number;
}

interface GoalEvolutionCardProps {
  weeklyProgress?: WeeklyProgressItem[];
}

/** La fecha llega como "YYYY-MM-DD..." y se interpreta en la hora local del celular. */
function toLocalDay(value: string): Date {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day);
}

const formatDay = (date: Date) =>
  date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });

export function GoalEvolutionCard({ weeklyProgress = [] }: GoalEvolutionCardProps) {
  const today = new Date();
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7));

  // Solo semanas ya iniciadas (las futuras aún no tienen tiempo registrado); las 6 últimas.
  const points = weeklyProgress
    .filter((item) => toLocalDay(item.week_start) <= today)
    .slice(-6);
  const thisWeekMinutes = points
    .filter((item) => toLocalDay(item.week_start).getTime() === monday.getTime())
    .reduce((total, item) => total + item.minutes_spent, 0);
  const hasTime = points.some((item) => item.minutes_spent > 0);
  // El eje se ajusta al valor más alto (múltiplo de 30, mínimo 60).
  const axisMax = Math.max(60, Math.ceil(Math.max(0, ...points.map((p) => p.minutes_spent)) / 30) * 30);

  return (
    <View style={styles.card}>
      <View style={styles.cardHeaderRowSpace}>
        <View>
          <Text style={styles.sectionCategory}>EVOLUCIÓN</Text>
          <Text style={styles.sectionTitle}>Tiempo dedicado</Text>
        </View>
        {hasTime ? (
          <View style={styles.badgeEvolution}>
            <Text style={styles.badgeEvolutionText}>{thisWeekMinutes} min esta semana</Text>
          </View>
        ) : null}
      </View>

      {hasTime ? (
        <>
          <View style={styles.chartContainer}>
            <View style={styles.yAxisLabels}>
              {[1, 2 / 3, 1 / 3, 0].map((ratio) => (
                <Text key={ratio} style={styles.axisText}>{Math.round(axisMax * ratio)}m</Text>
              ))}
            </View>

            <View style={styles.graphArea}>
              <View style={[styles.gridLine, { top: '0%' }]} />
              <View style={[styles.gridLine, { top: '33%' }]} />
              <View style={[styles.gridLine, { top: '66%' }]} />
              <View style={[styles.gridLine, { top: '100%' }]} />

              <View style={styles.lineOverlay} />

              {points.map((pt) => (
                <View
                  key={pt.week_start}
                  style={[styles.pointWrapper, { bottom: `${(pt.minutes_spent / axisMax) * 100}%` }]}
                >
                  <View style={styles.dataPoint} />
                </View>
              ))}
            </View>
          </View>

          <View style={styles.xAxisLabels}>
            {points.map((pt) => (
              <Text key={pt.week_start} style={styles.axisText} numberOfLines={1}>
                {formatDay(toLocalDay(pt.week_start))}
              </Text>
            ))}
          </View>
        </>
      ) : (
        <Text style={styles.axisText}>Aún no registraste tiempo en este objetivo.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E4E7EB',
    shadowColor: '#000',
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 2,
  },
  cardHeaderRowSpace: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  sectionCategory: {
    fontSize: 10,
    fontWeight: '700',
    color: '#174A62',
    letterSpacing: 0.5,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#0F2C40',
  },
  badgeEvolution: {
    backgroundColor: '#EBF5FB',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  badgeEvolutionText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#174A62',
  },
  chartContainer: {
    flexDirection: 'row',
    height: 130,
    alignItems: 'center',
    marginBottom: 8,
  },
  yAxisLabels: {
    width: 34,
    height: '100%',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingRight: 8,
  },
  axisText: {
    fontSize: 9,
    color: '#9FB3C8',
  },
  graphArea: {
    flex: 1,
    height: '100%',
    position: 'relative',
    justifyContent: 'flex-end',
  },
  gridLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: '#F0F4F8',
  },
  lineOverlay: {
    position: 'absolute',
    top: 20,
    bottom: 10,
    left: 15,
    right: 15,
    borderBottomWidth: 2.5,
    borderColor: '#38B2AC',
    opacity: 0.8,
  },
  pointWrapper: {
    position: 'absolute',
    alignItems: 'center',
    transform: [{ translateX: -6 }],
  },
  dataPoint: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 3,
    borderColor: '#38B2AC',
  },
  xAxisLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingLeft: 34,
  },
});