import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {BackHandler} from 'react-native';
import {useFocusEffect, usePreventRemove} from '@react-navigation/native';

type FlowNavigation = {
  navigate: (...args: any[]) => void;
  replace: (...args: any[]) => void;
  reset: (...args: any[]) => void;
  dispatch: (...args: any[]) => void;
};
type Completion = {run: () => void};

/** Only the processing flow receives this navigation object, never back handlers. */
export function useLoadingNavigation<T extends FlowNavigation>(navigation: T): T {
  const [completion, setCompletion] = useState<Completion | null>(null);
  const executed = useRef<Completion | null>(null);

  // Block every removal while processing, including parent-stack actions.
  // Back does not change completion state or touch the running request.
  usePreventRemove(completion === null, () => {});
  useFocusEffect(useCallback(() => {
    const hardware = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => hardware.remove();
  }, []));

  // Commit the unlocked state before dispatching the flow's next-screen action.
  useEffect(() => {
    if (completion && executed.current !== completion) {
      executed.current = completion;
      completion.run();
    }
  }, [completion]);

  return useMemo(() => {
    // A completion can race another callback before React commits the unlock.
    // Keep the first destination for this loader instance.
    const complete = (run: () => void) => setCompletion(current => current ?? {run});
    return {
      ...navigation,
      navigate: (...args: any[]) => complete(() => navigation.navigate(...args)),
      replace: (...args: any[]) => complete(() => navigation.replace(...args)),
      reset: (...args: any[]) => complete(() => navigation.reset(...args)),
      dispatch: (...args: any[]) => complete(() => navigation.dispatch(...args)),
    } as T;
  }, [navigation]);
}
