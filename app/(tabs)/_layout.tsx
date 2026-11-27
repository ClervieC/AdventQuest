import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { AnimatedTabBar } from "../../components/AnimatedTabBar";
import { useI18n } from "../../services/i18n";

export default function TabLayout() {
  const { tr } = useI18n();

  return (
    <Tabs
      // Barre du bas animée : pastille qui glisse, icônes qui rebondissent (components/AnimatedTabBar)
      tabBar={(props) => <AnimatedTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: tr("Calendrier", "Calendar"),
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="calendar" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="games"
        options={{
          title: tr("Jeux", "Games"),
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="game-controller" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="leaderboard"
        options={{
          title: tr("Classement", "Leaderboard"),
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="trophy" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: tr("Profil", "Profile"),
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
