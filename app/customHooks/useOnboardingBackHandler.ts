import {useEffect} from 'react';
import {BackHandler} from 'react-native';
import {useCommittedRef} from './useCommittedRef';

type NavigationRef = {current: {
  getCurrentRoute: () => {name: string} | undefined;
  canGoBack: () => boolean;
} | null};

export function useOnboardingBackHandler(
  navigationRef: NavigationRef,
  onboarded: boolean,
  prompt: () => void,
): void {
  const latestPrompt = useCommittedRef(prompt);
  useEffect(() => {
    let awaitingExit = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const hardware = BackHandler.addEventListener('hardwareBackPress', () => {
      const navigation = navigationRef.current;
      if (!navigation) return false;
      if (navigation.getCurrentRoute()?.name === 'LoadingScreen') return true;
      // The root has only one Localization route even while its nested stack grows.
      if (navigation.canGoBack() || onboarded) {
        awaitingExit = false;
        if (timer) clearTimeout(timer);
        return false;
      }
      if (awaitingExit) {
        BackHandler.exitApp();
      } else {
        awaitingExit = true;
        latestPrompt.current();
        timer = setTimeout(() => {awaitingExit = false;}, 2000);
      }
      return true;
    });
    return () => {
      if (timer) clearTimeout(timer);
      hardware.remove();
    };
  }, [navigationRef, onboarded, latestPrompt]);
}
