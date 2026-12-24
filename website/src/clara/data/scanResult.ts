import { MetricIconName } from '../components/home/metricIcons';

export type Metric = {
  id: string;
  icon: MetricIconName;
  title: string;
  status: string;
  /** The phone could not read this area: status is a camera tip, not a result. */
  unavailable?: boolean;
};

export type Scan = {
  id: string;
  dateLabel: string;
  skinType: string;
  skinNote: string;
  metrics: Metric[];
  /** The photo that was analysed. */
  photoUri?: string;
  /** How strong each reading was, used to put matching products first. */
  levels?: { id: string; level: string }[];
};
