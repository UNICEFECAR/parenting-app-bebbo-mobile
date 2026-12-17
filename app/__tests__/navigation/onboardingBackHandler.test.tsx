import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {BackHandler} from 'react-native';
import {useOnboardingBackHandler} from '../../customHooks/useOnboardingBackHandler';

let view: TestRenderer.ReactTestRenderer;
let back: () => boolean;
const prompt = jest.fn();
const navigation = {getCurrentRoute: jest.fn(), canGoBack: jest.fn()};
const ref = {current: navigation};
function Root() {useOnboardingBackHandler(ref, false, prompt); return null;}
beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  jest.useFakeTimers();
  jest.clearAllMocks();
  navigation.getCurrentRoute.mockReturnValue({name: 'CountryLanguageConfirmation'});
  navigation.canGoBack.mockReturnValue(false);
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    back = handler as () => boolean;
    return {remove: jest.fn()};
  });
  jest.spyOn(BackHandler, 'exitApp').mockImplementation(() => {});
  act(() => {view = TestRenderer.create(<Root />);});
});
afterEach(() => {act(() => view.unmount()); jest.restoreAllMocks(); jest.useRealTimers();});

test('first-launch nested navigation defers to the navigator without rerendering the root', () => {
  navigation.getCurrentRoute.mockReturnValue({name: 'LanguageSelection'});
  navigation.canGoBack.mockReturnValue(true);
  expect(back()).toBe(false);
  expect(back()).toBe(false);
  expect(prompt).not.toHaveBeenCalled();
  expect(BackHandler.exitApp).not.toHaveBeenCalled();
});
test('exit confirmation applies only at the onboarding root and expires', () => {
  expect(back()).toBe(true);
  expect(prompt).toHaveBeenCalledTimes(1);
  jest.advanceTimersByTime(2001);
  expect(back()).toBe(true);
  expect(prompt).toHaveBeenCalledTimes(2);
  expect(BackHandler.exitApp).not.toHaveBeenCalled();
  expect(back()).toBe(true);
  expect(BackHandler.exitApp).toHaveBeenCalledTimes(1);
});
test('loading continues to block back navigation', () => {
  navigation.getCurrentRoute.mockReturnValue({name: 'LoadingScreen'});
  navigation.canGoBack.mockReturnValue(true);
  expect(back()).toBe(true);
  expect(prompt).not.toHaveBeenCalled();
});
