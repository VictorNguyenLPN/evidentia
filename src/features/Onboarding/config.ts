import type { InterestAreaKey } from '@lobechat/const';
import { LEGAL_INTEREST_AREA_KEYS } from '@lobechat/const';
import type { LucideIcon } from 'lucide-react';
import {
  BabyIcon,
  BriefcaseIcon,
  Building2Icon,
  CalculatorIcon,
  CameraIcon,
  ChartNetworkIcon,
  CodeXmlIcon,
  CompassIcon,
  GavelIcon,
  GraduationCapIcon,
  HandCoinsIcon,
  HeartIcon,
  HomeIcon,
  LandmarkIcon,
  LeafIcon,
  LightbulbIcon,
  LineChartIcon,
  MapPinIcon,
  PaintBucketIcon,
  PenIcon,
  PercentIcon,
  ScaleIcon,
  SettingsIcon,
  ShieldCheckIcon,
  TargetIcon,
  UsersIcon,
} from 'lucide-react';

/**
 * Predefined interest areas with icons and translation keys.
 * Use with `t('interests.area.${key}')` from 'onboarding' namespace.
 */
// Agents: keep legacy icons for saved interests and task templates; do not prune them.
export const INTEREST_AREA_ICONS: Record<InterestAreaKey, LucideIcon> = {
  'criminal-law': GavelIcon,
  'civil-law': ScaleIcon,
  'administrative-law': LandmarkIcon,
  'commercial-law': Building2Icon,
  'labor-law': BriefcaseIcon,
  'land-law': MapPinIcon,
  'marriage-family-law': UsersIcon,
  'tax-law': HandCoinsIcon,
  'accounting': CalculatorIcon,
  'intellectual-property-law': LightbulbIcon,
  'social-insurance-law': ShieldCheckIcon,
  'environmental-law': LeafIcon,
  'business': ChartNetworkIcon,
  'coding': CodeXmlIcon,
  'creator': CameraIcon,
  'design': PaintBucketIcon,
  'education': GraduationCapIcon,
  'finance-legal': ScaleIcon,
  'health': HeartIcon,
  'hobbies': CompassIcon,
  'hr': UsersIcon,
  'investing': LineChartIcon,
  'marketing': PercentIcon,
  'operations': SettingsIcon,
  'parenting': BabyIcon,
  'personal': HomeIcon,
  'product': TargetIcon,
  'sales': HandCoinsIcon,
  'writing': PenIcon,
};

export const INTEREST_AREAS = LEGAL_INTEREST_AREA_KEYS.map((key) => ({
  icon: INTEREST_AREA_ICONS[key],
  key,
}));

export type { InterestAreaKey } from '@lobechat/const';
