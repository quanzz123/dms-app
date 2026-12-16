import { Ionicons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BirthDateModal } from '@/components/birth-date-modal';
import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import { CustomerCreateFormValues, customerCreateSchema } from '@/schemas';
import { UnauthorizedError } from '@/services/auth';
import { createCustomer } from '@/services/customers';
import {
  fetchDistricts,
  fetchProvinces,
  fetchWards,
} from '@/services/locations';
import { uploadMultipleMedia } from '@/services/media';
import { DistrictItem, LocalImageAsset, LocationItem, WardItem } from '@/types';

const BRAND_BLUE = '#0068B7';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';

function toIsoDate(ddmmyyyy: string): string | undefined {
  const parts = ddmmyyyy.trim().split('/');
  if (parts.length !== 3) {
    return undefined;
  }
  const [dd, mm, yyyy] = parts;
  if (!dd || !mm || !yyyy) {
    return undefined;
  }
  return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
}

export default function CustomerCreateScreen() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const accessToken = session?.accessToken;

  const [avatarAsset, setAvatarAsset] = useState<LocalImageAsset | null>(null);
  const [birthModalVisible, setBirthModalVisible] = useState(false);

  const [province, setProvince] = useState<LocationItem | null>(null);
  const [district, setDistrict] = useState<DistrictItem | null>(null);
  const [ward, setWard] = useState<WardItem | null>(null);

  const [locationModalLevel, setLocationModalLevel] = useState<
    'province' | 'district' | 'ward' | null
  >(null);
  const [locationSearch, setLocationSearch] = useState('');
  const [debouncedLocationSearch, setDebouncedLocationSearch] = useState('');

  const clientIdRef = useRef<string>(Crypto.randomUUID());

  const {
    control,
    handleSubmit,
    setValue,
    formState: { isValid },
  } = useForm<CustomerCreateFormValues>({
    resolver: zodResolver(customerCreateSchema),
    defaultValues: {
      fullName: '',
      phoneNumber: '',
      birthDate: '',
      gender: 'male',
      address: '',
      customerType: 'individual',
      taxCode: '',
      note: '',
    },
    mode: 'onChange',
  });

  const birthDate = useWatch({ control, name: 'birthDate' });
  const gender = useWatch({ control, name: 'gender' });
  const customerType = useWatch({ control, name: 'customerType' });

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedLocationSearch(locationSearch.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [locationSearch]);

  const locationQueryEnabled =
    Boolean(locationModalLevel && accessToken) &&
    (locationModalLevel === 'province' ||
      (locationModalLevel === 'district' && Boolean(province)) ||
      (locationModalLevel === 'ward' && Boolean(district)));

  const locationQuery = useQuery({
    queryKey: [
      'locations',
      locationModalLevel,
      province?.id ?? null,
      district?.id ?? null,
      debouncedLocationSearch,
    ],
    queryFn: async (): Promise<(LocationItem | DistrictItem | WardItem)[]> => {
      const search = debouncedLocationSearch || undefined;
      if (locationModalLevel === 'province') {
        return fetchProvinces(accessToken!, search);
      }
      if (locationModalLevel === 'district') {
        return fetchDistricts(accessToken!, province!.id, search);
      }
      return fetchWards(accessToken!, district!.id, search);
    },
    enabled: locationQueryEnabled,
  });

  const locationItems = locationQuery.data ?? [];
  const locationsLoading = locationQuery.isPending && locationQueryEnabled;
  const locationsError =
    locationQuery.error instanceof Error
      ? locationQuery.error.message
      : locationQuery.isError
        ? 'Không thể tải danh sách địa chỉ.'
        : null;

  const pickAvatar = async (source: 'camera' | 'library') => {
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Cần quyền Camera', 'Vui lòng cấp quyền camera để chụp ảnh.');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (!res.canceled && res.assets.length > 0) {
        const asset = res.assets[0];
        setAvatarAsset({
          uri: asset.uri,
          fileName: asset.fileName,
          mimeType: asset.mimeType,
          width: asset.width,
          height: asset.height,
        });
      }
      return;
    }

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Cần quyền Thư viện', 'Vui lòng cấp quyền thư viện để chọn ảnh.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!res.canceled && res.assets.length > 0) {
      const asset = res.assets[0];
      setAvatarAsset({
        uri: asset.uri,
        fileName: asset.fileName,
        mimeType: asset.mimeType,
        width: asset.width,
        height: asset.height,
      });
    }
  };

  const handleAvatarPress = () => {
    if (Platform.OS === 'web') {
      pickAvatar('library');
      return;
    }
    Alert.alert('Ảnh đại diện', 'Chọn nguồn ảnh', [
      { text: 'Chụp ảnh', onPress: () => pickAvatar('camera') },
      { text: 'Chọn từ thư viện', onPress: () => pickAvatar('library') },
      { text: 'Hủy', style: 'cancel' },
    ]);
  };

  const handleSelectLocation = (level: 'province' | 'district' | 'ward') => {
    if (level === 'district' && !province) {
      return;
    }
    if (level === 'ward' && !district) {
      return;
    }
    setLocationSearch('');
    setDebouncedLocationSearch('');
    setLocationModalLevel(level);
  };

  const createCustomerMutation = useMutation({
    mutationFn: async (values: CustomerCreateFormValues) => {
      let avatarUrl: string | undefined;
      if (avatarAsset) {
        const uploaded = await uploadMultipleMedia(accessToken!, [avatarAsset], 'general');
        avatarUrl = uploaded[0]?.secureUrl;
      }

      return createCustomer(accessToken!, {
        clientId: clientIdRef.current,
        fullName: values.fullName.trim(),
        phoneNumber: values.phoneNumber.replace(/\s+/g, ''),
        address: values.address.trim(),
        province: province?.name,
        district: district?.name,
        ward: ward?.name,
        dateOfBirth: toIsoDate(values.birthDate),
        gender: values.gender === 'male' ? 'MALE' : 'FEMALE',
        customerType: values.customerType === 'individual' ? 'INDIVIDUAL' : 'COMPANY',
        taxCode: values.taxCode?.trim() || undefined,
        description: values.note?.trim() || undefined,
        avatar: avatarUrl,
      });
    },
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.customers.all });
      Alert.alert('Thành công', `Đã tạo khách hàng ${created.fullName} (${created.code}).`, [
        { text: 'OK', onPress: () => router.back() },
      ]);
    },
    onError: (error) => {
      if (error instanceof UnauthorizedError) {
        return;
      }
      Alert.alert(
        'Không thể tạo khách hàng',
        error instanceof Error ? error.message : 'Vui lòng thử lại.',
      );
    },
  });

  const isSubmitting = createCustomerMutation.isPending;

  const canSubmit = isValid && !isSubmitting;

  const onSubmit = (values: CustomerCreateFormValues) => {
    if (!accessToken || isSubmitting) {
      return;
    }
    createCustomerMutation.mutate(values);
  };

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top']} style={styles.safeTop}>
        {__DEV__ && (
          <View style={styles.stagingBadge}>
            <Text style={styles.stagingText}>STAGING</Text>
          </View>
        )}

        <View style={styles.headerRow}>
          <Pressable
            style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Quay lại">
            <Ionicons name="chevron-back" size={22} color={BRAND_BLUE} />
          </Pressable>
          <Text style={styles.headerTitle}>Thêm khách mới</Text>
          <View style={styles.headerSpacer} />
        </View>
      </SafeAreaView>

      <KeyboardAvoidingView
        style={styles.keyboardFlex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {/* Avatar Picker */}
          <View style={styles.avatarSection}>
            <Pressable
              style={({ pressed }) => [styles.avatarWrapper, pressed && styles.pressed]}
              onPress={handleAvatarPress}>
              <View style={styles.avatarCircle}>
                {avatarAsset ? (
                  <Image
                    source={{ uri: avatarAsset.uri }}
                    style={styles.avatarImage}
                    contentFit="cover"
                  />
                ) : (
                  <Ionicons name="camera" size={26} color={BRAND_BLUE} />
                )}
              </View>
              <View style={styles.avatarPlusBadge}>
                <Ionicons name="add" size={16} color="#FFFFFF" />
              </View>
            </Pressable>
            <Pressable onPress={handleAvatarPress} hitSlop={8}>
              <Text style={styles.avatarLinkText}>Thêm ảnh đại diện</Text>
            </Pressable>
          </View>

          {/* Tên khách hàng * */}
          <Text style={styles.fieldLabel}>
            Tên khách hàng <Text style={styles.requiredMark}>*</Text>
          </Text>
          <Controller
            control={control}
            name="fullName"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                style={styles.textInput}
                placeholder="Nhập tên khách hàng"
                placeholderTextColor="#9CA3AF"
                value={value}
                onBlur={onBlur}
                onChangeText={onChange}
              />
            )}
          />

          {/* Số điện thoại * */}
          <Text style={styles.fieldLabel}>
            Số điện thoại <Text style={styles.requiredMark}>*</Text>
          </Text>
          <Controller
            control={control}
            name="phoneNumber"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                style={styles.textInput}
                placeholder="Ví dụ 0938 112 233"
                placeholderTextColor="#9CA3AF"
                value={value}
                onBlur={onBlur}
                onChangeText={onChange}
                keyboardType="phone-pad"
              />
            )}
          />

          {/* Ngày sinh * */}
          <Pressable
            style={({ pressed }) => [styles.selectRowCard, pressed && styles.pressed]}
            onPress={() => setBirthModalVisible(true)}>
            <Text style={styles.selectRowLabel}>
              Ngày sinh <Text style={styles.requiredMark}>*</Text>
            </Text>
            <View style={styles.selectRowRight}>
              <Text
                style={[
                  styles.selectValueText,
                  !birthDate && styles.selectPlaceholderText,
                ]}>
                {birthDate || 'dd/mm/yyyy'}
              </Text>
              <Ionicons name="chevron-forward" size={16} color="#9CA3AF" />
            </View>
          </Pressable>

          {/* Giới tính */}
          <Text style={styles.fieldLabel}>Giới tính</Text>
          <View style={styles.segmentedTrack}>
            {(
              [
                { key: 'male', label: 'Nam' },
                { key: 'female', label: 'Nữ' },
              ] as const
            ).map((opt) => {
              const active = gender === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  style={[styles.segmentedItem, active && styles.segmentedItemActive]}
                  onPress={() => setValue('gender', opt.key, { shouldValidate: true })}>
                  <Text
                    style={[
                      styles.segmentedLabel,
                      active && styles.segmentedLabelActive,
                    ]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Location Card */}
          <View style={styles.locationCard}>
            <Pressable
              style={styles.locationRow}
              onPress={() => handleSelectLocation('province')}>
              <Text style={styles.locationLabel}>Tỉnh / Thành phố</Text>
              <View style={styles.selectRowRight}>
                <Text
                  style={[
                    styles.selectValueText,
                    !province && styles.selectPlaceholderText,
                  ]}>
                  {province?.name ?? 'Chọn'}
                </Text>
                <Ionicons name="chevron-forward" size={16} color="#9CA3AF" />
              </View>
            </Pressable>

            <View style={styles.divider} />

            <Pressable
              style={styles.locationRow}
              disabled={!province}
              onPress={() => handleSelectLocation('district')}>
              <Text
                style={[styles.locationLabel, !province && styles.locationLabelDisabled]}>
                Quận / Huyện
              </Text>
              <View style={styles.selectRowRight}>
                <Text
                  style={[
                    styles.selectValueText,
                    !district && styles.selectPlaceholderText,
                  ]}>
                  {district?.name ?? 'Chọn'}
                </Text>
                <Ionicons name="chevron-forward" size={16} color="#9CA3AF" />
              </View>
            </Pressable>

            <View style={styles.divider} />

            <Pressable
              style={styles.locationRow}
              disabled={!district}
              onPress={() => handleSelectLocation('ward')}>
              <Text
                style={[styles.locationLabel, !district && styles.locationLabelDisabled]}>
                Phường / Xã
              </Text>
              <View style={styles.selectRowRight}>
                <Text
                  style={[
                    styles.selectValueText,
                    !ward && styles.selectPlaceholderText,
                  ]}>
                  {ward?.name ?? 'Chọn'}
                </Text>
                <Ionicons name="chevron-forward" size={16} color="#9CA3AF" />
              </View>
            </Pressable>
          </View>

          {/* Địa chỉ * */}
          <Text style={styles.fieldLabel}>
            Địa chỉ <Text style={styles.requiredMark}>*</Text>
          </Text>
          <Controller
            control={control}
            name="address"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                style={styles.multilineInput}
                placeholder="Số nhà, tên đường"
                placeholderTextColor="#9CA3AF"
                value={value}
                onBlur={onBlur}
                onChangeText={onChange}
                multiline
                textAlignVertical="top"
              />
            )}
          />

          {/* Loại khách */}
          <Text style={styles.fieldLabel}>Loại khách</Text>
          <View style={styles.segmentedTrack}>
            {(
              [
                { key: 'individual', label: 'Cá nhân' },
                { key: 'company', label: 'Công ty' },
              ] as const
            ).map((opt) => {
              const active = customerType === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  style={[styles.segmentedItem, active && styles.segmentedItemActive]}
                  onPress={() => setValue('customerType', opt.key, { shouldValidate: true })}>
                  <Text
                    style={[
                      styles.segmentedLabel,
                      active && styles.segmentedLabelActive,
                    ]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Mã số thuế */}
          <Text style={styles.fieldLabel}>Mã số thuế</Text>
          <Controller
            control={control}
            name="taxCode"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                style={styles.textInput}
                placeholder="Nhập mã số thuế"
                placeholderTextColor="#9CA3AF"
                value={value}
                onBlur={onBlur}
                onChangeText={onChange}
              />
            )}
          />

          {/* Ghi chú */}
          <Text style={styles.fieldLabel}>Ghi chú</Text>
          <Controller
            control={control}
            name="note"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                style={styles.multilineInput}
                placeholder="Nhập ghi chú"
                placeholderTextColor="#9CA3AF"
                value={value}
                onBlur={onBlur}
                onChangeText={onChange}
                multiline
                textAlignVertical="top"
              />
            )}
          />
        </ScrollView>

        <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
          <Pressable
            style={({ pressed }) => [
              styles.submitButton,
              !canSubmit && styles.submitButtonDisabled,
              pressed && canSubmit && styles.pressed,
            ]}
            onPress={() => void handleSubmit(onSubmit)()}
            disabled={!canSubmit}>
            {isSubmitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitButtonText}>Tạo khách hàng</Text>
            )}
          </Pressable>
        </SafeAreaView>
      </KeyboardAvoidingView>

      {/* Location Picker Bottom Sheet (Province / District) */}
      <Modal
        visible={locationModalLevel !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setLocationModalLevel(null)}>
        <Pressable
          style={styles.sheetBackdrop}
          onPress={() => setLocationModalLevel(null)}>
          <Pressable style={styles.sheetContainer} onPress={() => {}}>
            <View style={styles.dragHandle} />
            <View style={styles.sheetHeader}>
              <View style={styles.sheetHeaderSpacer} />
              <Text style={styles.sheetTitle}>
                {locationModalLevel === 'ward'
                  ? 'Chọn phường / xã'
                  : locationModalLevel === 'district'
                    ? 'Chọn quận / huyện'
                    : 'Chọn tỉnh / thành phố'}
              </Text>
              <Pressable
                style={({ pressed }) => [styles.sheetCloseBtn, pressed && styles.pressed]}
                onPress={() => setLocationModalLevel(null)}
                hitSlop={8}>
                <Ionicons name="close" size={20} color={BRAND_BLUE} />
              </Pressable>
            </View>

            {/* Breadcrumb bar: Tỉnh > Huyện > Xã */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.breadcrumbRow}>
              <Pressable
                style={[
                  styles.breadcrumbItem,
                  locationModalLevel === 'province' && styles.breadcrumbItemActive,
                ]}
                onPress={() => {
                  if (locationModalLevel !== 'province') {
                    setLocationSearch('');
                    setDebouncedLocationSearch('');
                    setLocationModalLevel('province');
                  }
                }}>
                <Text
                  style={[
                    styles.breadcrumbText,
                    locationModalLevel === 'province' && styles.breadcrumbTextActive,
                  ]}>
                  {province?.name ?? 'Tỉnh / TP'}
                </Text>
              </Pressable>

              {(province !== null || locationModalLevel !== 'province') && (
                <>
                  <Ionicons name="chevron-forward" size={14} color="#9CA3AF" />
                  <Pressable
                    style={[
                      styles.breadcrumbItem,
                      locationModalLevel === 'district' && styles.breadcrumbItemActive,
                    ]}
                    disabled={!province}
                    onPress={() => {
                      if (province && locationModalLevel !== 'district') {
                        setLocationSearch('');
                        setDebouncedLocationSearch('');
                        setLocationModalLevel('district');
                      }
                    }}>
                    <Text
                      style={[
                        styles.breadcrumbText,
                        locationModalLevel === 'district' && styles.breadcrumbTextActive,
                        !province && styles.breadcrumbTextDisabled,
                      ]}>
                      {district?.name ?? 'Quận / Huyện'}
                    </Text>
                  </Pressable>
                </>
              )}

              {(district !== null || locationModalLevel === 'ward') && (
                <>
                  <Ionicons name="chevron-forward" size={14} color="#9CA3AF" />
                  <Pressable
                    style={[
                      styles.breadcrumbItem,
                      locationModalLevel === 'ward' && styles.breadcrumbItemActive,
                    ]}
                    disabled={!district}
                    onPress={() => {
                      if (district && locationModalLevel !== 'ward') {
                        setLocationSearch('');
                        setDebouncedLocationSearch('');
                        setLocationModalLevel('ward');
                      }
                    }}>
                    <Text
                      style={[
                        styles.breadcrumbText,
                        locationModalLevel === 'ward' && styles.breadcrumbTextActive,
                        !district && styles.breadcrumbTextDisabled,
                      ]}>
                      {ward?.name ?? 'Phường / Xã'}
                    </Text>
                  </Pressable>
                </>
              )}
            </ScrollView>

            <View style={styles.sheetSearchPill}>
              <Ionicons name="search-outline" size={18} color="#9CA3AF" />
              <TextInput
                style={styles.sheetSearchInput}
                placeholder="Tìm theo tên..."
                placeholderTextColor="#9CA3AF"
                value={locationSearch}
                onChangeText={setLocationSearch}
                autoCapitalize="none"
                autoCorrect={false}
              />
              {locationSearch.length > 0 && (
                <Pressable onPress={() => setLocationSearch('')} hitSlop={8}>
                  <Ionicons name="close-circle" size={18} color="#9CA3AF" />
                </Pressable>
              )}
            </View>

            {locationsLoading ? (
              <View style={styles.sheetStateBox}>
                <ActivityIndicator color={BRAND_BLUE} />
              </View>
            ) : locationsError ? (
              <View style={styles.sheetStateBox}>
                <Text style={styles.sheetErrorText}>{locationsError}</Text>
              </View>
            ) : (
              <FlatList
                data={locationItems}
                keyExtractor={(item) => String(item.id)}
                keyboardShouldPersistTaps="handled"
                style={styles.sheetList}
                ItemSeparatorComponent={() => <View style={styles.divider} />}
                renderItem={({ item }) => {
                  const selected =
                    locationModalLevel === 'province'
                      ? province?.id === item.id
                      : locationModalLevel === 'district'
                        ? district?.id === item.id
                        : ward?.id === item.id;
                  return (
                    <Pressable
                      style={styles.sheetRow}
                      onPress={() => {
                        if (locationModalLevel === 'province') {
                          setProvince(item);
                          setDistrict(null);
                          setWard(null);
                          setLocationSearch('');
                          setDebouncedLocationSearch('');
                          setLocationModalLevel('district');
                        } else if (locationModalLevel === 'district') {
                          setDistrict(item as DistrictItem);
                          setWard(null);
                          setLocationSearch('');
                          setDebouncedLocationSearch('');
                          setLocationModalLevel('ward');
                        } else {
                          setWard(item as WardItem);
                          setLocationModalLevel(null);
                        }
                      }}>
                      <Text
                        style={[
                          styles.sheetRowText,
                          selected && styles.sheetRowTextSelected,
                        ]}>
                        {item.name}
                      </Text>
                      {selected && (
                        <Ionicons name="checkmark" size={18} color={BRAND_BLUE} />
                      )}
                    </Pressable>
                  );
                }}
                ListEmptyComponent={
                  <View style={styles.sheetStateBox}>
                    <Text style={styles.sheetEmptyText}>
                      Không tìm thấy kết quả phù hợp.
                    </Text>
                  </View>
                }
              />
            )}
          </Pressable>
        </Pressable>
      </Modal>

      <BirthDateModal
        visible={birthModalVisible}
        value={birthDate}
        onClose={() => setBirthModalVisible(false)}
        onConfirm={(formatted) => {
          setValue('birthDate', formatted, { shouldValidate: true });
          setBirthModalVisible(false);
        }}
      />
    </View>
  );
}

const cardShadow = Platform.select({
  ios: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
  },
  android: {
    elevation: 2,
  },
  web: {
    boxShadow: '0px 2px 10px rgba(15, 23, 42, 0.05)',
  },
});

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: SCREEN_BG,
  },
  safeTop: {
    backgroundColor: SCREEN_BG,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  stagingBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#DC2626',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
    marginBottom: 4,
  },
  stagingText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  headerSpacer: {
    width: 40,
  },
  keyboardFlex: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 24,
  },
  avatarSection: {
    alignItems: 'center',
    marginBottom: 20,
    gap: 10,
  },
  avatarWrapper: {
    width: 90,
    height: 90,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarCircle: {
    width: 86,
    height: 86,
    borderRadius: 43,
    backgroundColor: '#EBF5FF',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#60A5FA',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarPlusBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  avatarLinkText: {
    fontSize: 14,
    fontWeight: '600',
    color: BRAND_BLUE,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#4B5563',
    marginBottom: 8,
  },
  requiredMark: {
    color: '#DC2626',
  },
  textInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    height: 50,
    paddingHorizontal: 16,
    fontSize: 15,
    color: TEXT_DARK,
    marginBottom: 16,
    ...cardShadow,
  },
  multilineInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    minHeight: 92,
    padding: 16,
    fontSize: 15,
    color: TEXT_DARK,
    marginBottom: 16,
    ...cardShadow,
  },
  selectRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    height: 50,
    paddingHorizontal: 16,
    marginBottom: 16,
    ...cardShadow,
  },
  selectRowLabel: {
    fontSize: 15,
    fontWeight: '500',
    color: TEXT_DARK,
  },
  selectRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  selectValueText: {
    fontSize: 15,
    color: TEXT_DARK,
  },
  selectPlaceholderText: {
    color: '#9CA3AF',
  },
  segmentedTrack: {
    flexDirection: 'row',
    backgroundColor: '#EAECEF',
    borderRadius: 22,
    padding: 3,
    marginBottom: 16,
  },
  segmentedItem: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 19,
    alignItems: 'center',
  },
  segmentedItemActive: {
    backgroundColor: '#FFFFFF',
    ...cardShadow,
  },
  segmentedLabel: {
    fontSize: 15,
    fontWeight: '500',
    color: TEXT_MUTED,
  },
  segmentedLabelActive: {
    color: TEXT_DARK,
    fontWeight: '700',
  },
  locationCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 16,
    marginBottom: 16,
    ...cardShadow,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 15,
  },
  locationLabel: {
    fontSize: 15,
    fontWeight: '500',
    color: TEXT_DARK,
  },
  locationLabelDisabled: {
    color: '#9CA3AF',
  },
  divider: {
    height: 1,
    backgroundColor: '#F3F4F6',
  },
  bottomBar: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    backgroundColor: SCREEN_BG,
  },
  submitButton: {
    height: 50,
    borderRadius: 25,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitButtonDisabled: {
    backgroundColor: '#93C5FD',
  },
  submitButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  pressed: {
    opacity: 0.85,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    gap: 14,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  modalInput: {
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    height: 46,
    paddingHorizontal: 14,
    fontSize: 15,
    color: TEXT_DARK,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
  },
  modalCancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
  },
  modalConfirmBtn: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalConfirmText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    backgroundColor: SCREEN_BG,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 24,
    maxHeight: '78%',
  },
  dragHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#9CA3AF',
    alignSelf: 'center',
    marginBottom: 12,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sheetHeaderSpacer: {
    width: 36,
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  sheetCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  breadcrumbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingBottom: 12,
  },
  breadcrumbItem: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  breadcrumbItemActive: {
    backgroundColor: '#E5F1FB',
  },
  breadcrumbText: {
    fontSize: 14,
    fontWeight: '500',
    color: BRAND_BLUE,
  },
  breadcrumbTextActive: {
    fontWeight: '700',
  },
  breadcrumbTextDisabled: {
    color: '#9CA3AF',
  },
  sheetSearchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    height: 44,
    paddingHorizontal: 14,
    gap: 8,
    marginBottom: 12,
    ...cardShadow,
  },
  sheetSearchInput: {
    flex: 1,
    fontSize: 14,
    color: TEXT_DARK,
    paddingVertical: 6,
  },
  sheetList: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 14,
  },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  sheetRowText: {
    fontSize: 15,
    color: TEXT_DARK,
  },
  sheetRowTextSelected: {
    color: BRAND_BLUE,
    fontWeight: '600',
  },
  sheetStateBox: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  sheetErrorText: {
    fontSize: 14,
    color: '#DC2626',
    textAlign: 'center',
  },
  sheetEmptyText: {
    fontSize: 14,
    color: TEXT_MUTED,
  },
});
