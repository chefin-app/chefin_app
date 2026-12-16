// this is the bottom tab bar component
import React, { useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import theme from '../../styles/theme';
import { useNotifications } from '@/src/context/NotificationsContext';

// Props definition for the component, received from Expo Router's Tabs
interface BottomTabBarUserProps {
  state: any; // Contains info about the current navigation state (active route home)
  descriptors: any; // Contains options for each screen (like the 'title' option we set)
  // Expo Router 57 passes `navigation`; Expo Router 58 passes `emitter` and
  // `navigateToTab` instead. Support both so the bar works on either SDK.
  navigation?: any;
  emitter?: { emit: (event: any) => any };
  navigateToTab?: (routeKey: string) => void;
  onSearchDoubleTap?: () => void;
}

// Image imports — only active images now
const icons: Record<string, string> = {
  home: 'home',
  search: 'search-outline',
  notifications: 'notifications-outline',
  account: 'person-outline',
};

// its taking 3 props
const BottomTabBarUser: React.FC<BottomTabBarUserProps> = ({
  state,
  descriptors,
  navigation,
  emitter,
  navigateToTab,
  onSearchDoubleTap,
}) => {
  const lastSearchPressRef = useRef(0);
  const { unreadCounts } = useNotifications();

  // Emit through whichever API this Expo Router version provides.
  const emit = (event: any) =>
    emitter ? emitter.emit(event) : (navigation?.emit(event) ?? { defaultPrevented: false });
  const goToTab = (route: any) => {
    if (navigateToTab) navigateToTab(route.key);
    else navigation?.navigate({ name: route.name, merge: true });
  };

  return (
    // we are creating the horizontal tab bar at the bottom
    <View style={styles.container}>
      {/* we loop through each tab */}
      {state.routes.map((route: any, index: number) => {
        // we are getting the label for each tab
        const { options } = descriptors[route.key];
        const label =
          options.tabBarLabel !== undefined
            ? options.tabBarLabel
            : options.title !== undefined
              ? options.title
              : route.name;

        // we check if this tab is selected
        const isFocused = state.index === index;

        // if its active = set it as primary colour otherwise
        const textColor = isFocused ? theme.colors.primary : theme.colors.inactive;

        const iconName =
          route.name === 'notifications' && isFocused
            ? 'notifications'
            : icons[route.name] || 'help-circle-outline';
        const unreadCount = route.name === 'notifications' ? unreadCounts.customer : 0;

        // when we press on the tab
        const onPress = () => {
          const now = Date.now();
          const isSearchDoubleTap =
            route.name === 'search' && now - lastSearchPressRef.current <= 450;
          lastSearchPressRef.current = route.name === 'search' ? now : 0;

          const event = emit({
            type: 'tabPress',
            target: route.key, // identifying the choesen tab
            canPreventDefault: true, // we can allow others to block this event
          });

          if (!isFocused && !event.defaultPrevented) {
            // we navigate to that tab
            goToTab(route);
          }

          if (isSearchDoubleTap && !event.defaultPrevented) {
            onSearchDoubleTap?.();
          }
        };

        // we have a long press function if user holds the button for a while
        const onLongPress = () => {
          emit({
            type: 'tabLongPress',
            target: route.key,
          });
        };

        // Use the single active image for all states, tint it for active/inactive
        return (
          <TouchableOpacity
            // we are making each tab pressable
            key={route.key} // we track each tab
            accessibilityRole="button"
            accessibilityState={isFocused ? { selected: true } : {}} // shows which tab is active
            accessibilityLabel={
              options.tabBarAccessibilityLabel ||
              `${label}${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`
            }
            testID={options.tabBarTestID}
            onPress={onPress}
            onLongPress={onLongPress}
            style={styles.tabItem}
          >
            <Ionicons
              name={iconName as keyof typeof Ionicons.glyphMap}
              size={32}
              color={textColor}
            />
            {unreadCount > 0 ? (
              <View style={styles.unreadBadge}>
                <Text style={styles.unreadBadgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
              </View>
            ) : null}
            {/* we are applying styling */}
            <Text style={{ ...styles.tabLabel, color: textColor }}>{label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    height: 90, // Consistent height from Figma
    backgroundColor: theme.colors.surface, // White background
    borderTopWidth: 1, // Subtle border at the top
    borderTopColor: 'white',
    alignItems: 'center',
    justifyContent: 'space-around', // Distribute items evenly
    paddingBottom: 15, // Small padding for bottom safe area
  },
  tabItem: {
    flex: 1, // Each item takes equal space
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20, // Vertical padding inside each tab
    position: 'relative',
  },
  tabLabel: {
    fontSize: 10, // Small text size as per Figma
    marginTop: 2, // Space between icon and text
  },
  unreadBadge: {
    position: 'absolute',
    top: 14,
    left: '56%',
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: theme.colors.surface,
    backgroundColor: '#E5484D',
  },
  unreadBadgeText: { color: theme.colors.textOnAction, fontSize: 9, fontWeight: '800' },
});

export default BottomTabBarUser;
