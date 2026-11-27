import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text, TextInput } from 'react-native';
import { OnboardingScreen } from '../src/screens/OnboardingScreen';
import { updateOnboarding } from '../src/api';
import { saveVoiceLanguage } from '../src/services/voiceService';
import type { UserProfile } from '../src/types';

jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../src/api', () => ({
  updateOnboarding: jest.fn(),
}));
jest.mock('../src/services/voiceService', () => ({
  saveVoiceLanguage: jest.fn().mockResolvedValue(undefined),
}));

const user: UserProfile = {
  id: 'parent-1',
  name: 'Parent',
  email: 'parent@example.test',
  role: 'user',
  preferredLanguage: 'English',
  learnerAge: 8,
  dailyGoalMinutes: 15,
  previousLearningExperience: 'beginner',
  onboardingCompleted: false,
};

function findPressableByText(
  root: ReactTestRenderer.ReactTestInstance,
  text: string,
) {
  return root.findAll(
    node =>
      typeof node.props.onPress === 'function' &&
      node.findAll(
        child =>
          child.type === Text &&
          typeof child.props.children === 'string' &&
          child.props.children.includes(text),
      ).length > 0,
  )[0];
}

test('saves onboarding answers incrementally and completes with the full preference set', async () => {
  const updatedUser = { ...user, onboardingCompleted: true };
  (updateOnboarding as jest.Mock)
    .mockResolvedValueOnce({ message: 'Saved', user })
    .mockResolvedValueOnce({ message: 'Saved', user })
    .mockResolvedValueOnce({ message: 'Saved', user })
    .mockResolvedValueOnce({ message: 'Saved', user: updatedUser });
  const onComplete = jest.fn();
  let renderer: ReactTestRenderer.ReactTestRenderer | undefined;

  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <OnboardingScreen user={user} onComplete={onComplete} />,
    );
  });

  await ReactTestRenderer.act(async () => {
    findPressableByText(renderer!.root, 'Hindi').props.onPress();
  });
  await ReactTestRenderer.act(async () => {
    await findPressableByText(renderer!.root, 'Save and continue').props.onPress();
  });
  expect(updateOnboarding).toHaveBeenNthCalledWith(1, {
    preferredLanguage: 'Hindi',
  });

  await ReactTestRenderer.act(async () => {
    renderer!.root.findByType(TextInput).props.onChangeText('9');
  });
  await ReactTestRenderer.act(async () => {
    await findPressableByText(renderer!.root, 'Save and continue').props.onPress();
  });
  expect(updateOnboarding).toHaveBeenNthCalledWith(2, { learnerAge: 9 });

  await ReactTestRenderer.act(async () => {
    await findPressableByText(renderer!.root, 'Save and continue').props.onPress();
  });
  expect(updateOnboarding).toHaveBeenNthCalledWith(3, {
    dailyGoalMinutes: 15,
  });

  await ReactTestRenderer.act(async () => {
    await findPressableByText(renderer!.root, 'Finish setup').props.onPress();
  });
  expect(updateOnboarding).toHaveBeenNthCalledWith(4, {
    preferredLanguage: 'Hindi',
    learnerAge: 9,
    dailyGoalMinutes: 15,
    previousLearningExperience: 'beginner',
    onboardingCompleted: true,
  });
  expect(saveVoiceLanguage).toHaveBeenCalledWith('Hindi');
  expect(onComplete).toHaveBeenCalledWith(updatedUser);

  await ReactTestRenderer.act(async () => {
    renderer?.unmount();
  });
});
