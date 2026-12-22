'use client';
import { useEffect } from 'react';
import { startMonitoring } from '@/monitoring';

export function Monitoring() {
  useEffect(startMonitoring, []);
  return null;
}
