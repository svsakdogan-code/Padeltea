import React from 'react';
import { View, Text } from 'react-native';

export function mergeMatchesByStartTime(firebaseList: any[], otherList: any[]) {
  const map = new Map();
  const add = (m: any) => {
    if (m && m.startTime != null) map.set(String(m.startTime), m);
  };
  (Array.isArray(otherList) ? otherList : []).forEach(add);
  (Array.isArray(firebaseList) ? firebaseList : []).forEach(add);
  return Array.from(map.values()).sort((a: any, b: any) => (b.startTime || 0) - (a.startTime || 0));
}

export function formatHistoryTime(timestamp: number) {
  const d = new Date(timestamp);
  return `${d.getHours()}:${d.getMinutes().toString().padStart(2, '0')}`;
}

export function formatHistoryDate(timestamp: number) {
  return new Date(timestamp).toLocaleDateString();
}

export function formatHistoryDuration(ms: number) {
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export function getHistorySafeDuration(m: any) {
  if (m.endTime) return m.endTime - m.startTime;
  const lastAction = m.pointLog?.length > 0 ? m.pointLog[m.pointLog.length - 1].timestamp : m.startTime;
  return lastAction - m.startTime;
}

export function renderHistorySetScores(m: any) {
  const sets: any[] = [];
  if (!m.pointLog) return null;
  m.pointLog.forEach((entry: any, idx: number) => {
    const nextEntry = m.pointLog[idx + 1] || m;
    if (nextEntry.leftSets !== entry.leftSets || nextEntry.rightSets !== entry.rightSets) {
      sets.push({ l: entry.leftGames + (entry.side === 'blue' ? 1 : 0), r: entry.rightGames + (entry.side === 'red' ? 1 : 0) });
    }
  });
  if (sets.length === 0) return null;
  return sets;
}
