const CAPITAL_MAP_DISCLAIMER_ACKNOWLEDGED_ON_KEY = 'state565.capitalMapDisclaimerAcknowledgedOn.v1';
const VOLCANO_MAP_DISCLAIMER_ACKNOWLEDGED_ON_KEY = 'state565.volcanoMapDisclaimerAcknowledgedOn.v1';
const CANYON_CLASH_MAP_DISCLAIMER_ACKNOWLEDGED_ON_KEY = 'state565.canyonClashMapDisclaimerAcknowledgedOn.v1';

function getLocalDateKey(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

export function hasAcknowledgedCapitalMapDisclaimer(
  date = new Date(),
  storage: Pick<Storage, 'getItem'> = window.localStorage,
): boolean {
  return storage.getItem(CAPITAL_MAP_DISCLAIMER_ACKNOWLEDGED_ON_KEY) === getLocalDateKey(date);
}

export function acknowledgeCapitalMapDisclaimer(
  date = new Date(),
  storage: Pick<Storage, 'setItem'> = window.localStorage,
): void {
  storage.setItem(CAPITAL_MAP_DISCLAIMER_ACKNOWLEDGED_ON_KEY, getLocalDateKey(date));
}

export function hasAcknowledgedVolcanoMapDisclaimer(
  date = new Date(),
  storage: Pick<Storage, 'getItem'> = window.localStorage,
): boolean {
  return storage.getItem(VOLCANO_MAP_DISCLAIMER_ACKNOWLEDGED_ON_KEY) === getLocalDateKey(date);
}

export function acknowledgeVolcanoMapDisclaimer(
  date = new Date(),
  storage: Pick<Storage, 'setItem'> = window.localStorage,
): void {
  storage.setItem(VOLCANO_MAP_DISCLAIMER_ACKNOWLEDGED_ON_KEY, getLocalDateKey(date));
}

export function hasAcknowledgedCanyonClashMapDisclaimer(
  date = new Date(),
  storage: Pick<Storage, 'getItem'> = window.localStorage,
): boolean {
  return storage.getItem(CANYON_CLASH_MAP_DISCLAIMER_ACKNOWLEDGED_ON_KEY) === getLocalDateKey(date);
}

export function acknowledgeCanyonClashMapDisclaimer(
  date = new Date(),
  storage: Pick<Storage, 'setItem'> = window.localStorage,
): void {
  storage.setItem(CANYON_CLASH_MAP_DISCLAIMER_ACKNOWLEDGED_ON_KEY, getLocalDateKey(date));
}
