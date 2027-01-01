import { createSavedMarks } from './saved-marks';
import { readRodProgress } from './rod-checklist';

export const useRodProgress = createSavedMarks('fisch-finder-rod-progress-v1', readRodProgress);
