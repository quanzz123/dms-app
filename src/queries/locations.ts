import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/contexts/auth-context';
import { fetchDistricts, fetchProvinces, fetchWards } from '@/services/locations';
import { DistrictItem, LocationItem, WardItem } from '@/types';

export function useLocationPickerQuery(params: {
  level: 'province' | 'district' | 'ward' | null;
  provinceId?: number;
  districtId?: number;
  search?: string;
}) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;

  const enabled =
    Boolean(params.level && accessToken) &&
    (params.level === 'province' ||
      (params.level === 'district' && Boolean(params.provinceId)) ||
      (params.level === 'ward' && Boolean(params.districtId)));

  return useQuery({
    queryKey: [
      'locations',
      params.level,
      params.provinceId ?? null,
      params.districtId ?? null,
      params.search ?? '',
    ],
    queryFn: async (): Promise<(LocationItem | DistrictItem | WardItem)[]> => {
      const search = params.search || undefined;
      if (params.level === 'province') {
        return fetchProvinces(accessToken!, search);
      }
      if (params.level === 'district') {
        return fetchDistricts(accessToken!, params.provinceId!, search);
      }
      return fetchWards(accessToken!, params.districtId!, search);
    },
    enabled,
  });
}
