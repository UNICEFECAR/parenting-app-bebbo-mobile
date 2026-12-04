import 'react-native-popup-menu';

declare module 'react-native-popup-menu' {
  interface MenuOptionProps {
    /** Forwarded to the option's native Touchable by react-native-popup-menu. */
    testID?: string;
  }
}
