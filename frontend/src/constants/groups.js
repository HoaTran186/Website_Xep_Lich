export const DEPARTMENT_GROUPS = [
  {
    code: 'GV_DAT',
    label: 'GV chạy DAT',
    shortLabel: 'GV chạy DAT',
    badge: 'Có DAT',
    allowsDat: true,
    order: 1
  },
  {
    code: 'GV_SAN',
    label: 'GV trong sân',
    shortLabel: 'GV trong sân',
    badge: 'Có thể chạy DAT',
    allowsDat: true,
    order: 2
  },
  {
    code: 'NV_VAN_PHONG',
    label: 'NV văn phòng',
    shortLabel: 'NV văn phòng',
    badge: 'Không DAT',
    allowsDat: false,
    order: 3
  },
  {
    code: 'NV_HO_TRO',
    label: 'Nhóm văn phòng tách riêng (Chi – Diệp/Thúy)',
    shortLabel: 'Nhóm Chi – Diệp/Thúy',
    badge: 'Không DAT • Tách riêng',
    allowsDat: false,
    order: 4
  }
];

export const GROUP_BY_CODE = Object.fromEntries(
  DEPARTMENT_GROUPS.map((g) => [g.code, g])
);

export function getGroupMeta(code, groups = DEPARTMENT_GROUPS) {
  const list = Array.isArray(groups) && groups.length > 0 ? groups : DEPARTMENT_GROUPS;
  return (
    list.find((g) => g.code === code) ||
    GROUP_BY_CODE[code] ||
    list.find((g) => g.code === 'NV_VAN_PHONG') ||
    GROUP_BY_CODE.NV_VAN_PHONG
  );
}
