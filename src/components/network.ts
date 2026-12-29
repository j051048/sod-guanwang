// These hints are optional. Required images and controls must always work.
const {connection} = navigator as Navigator & {
  connection?: {saveData?: boolean; effectiveType?: string; downlink?: number};
};
export function dataLimited(){
  return connection?.saveData || connection?.effectiveType?.endsWith('2g');
}
export function allowWarmup(){
  return !document.hidden && navigator.onLine && !dataLimited() &&
    (!connection?.effectiveType || connection.effectiveType==='4g') &&
    (connection?.downlink===undefined || connection.downlink>=1.5);
}
