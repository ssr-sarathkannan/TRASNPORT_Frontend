import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../lib/constants';

export function Screen({ children, refreshing, onRefresh }: {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        refreshControl={onRefresh ? (
          <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} />
        ) : undefined}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function Heading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={styles.heading}>
      <Text style={styles.title}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

export function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

export function Label({ children, required = false }: { children: ReactNode; required?: boolean }) {
  return (
    <Text style={styles.label}>
      {children}
      {required ? <Text style={styles.required}> *</Text> : null}
    </Text>
  );
}

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  showPasswordToggle,
  keyboardType,
  multiline,
  autoCapitalize,
  required,
  hint,
  error,
  maxLength,
  returnKeyType,
  onSubmitEditing,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  showPasswordToggle?: boolean;
  keyboardType?: 'default' | 'email-address' | 'numeric' | 'phone-pad' | 'decimal-pad';
  multiline?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  required?: boolean;
  hint?: string;
  error?: string;
  maxLength?: number;
  returnKeyType?: 'done' | 'go' | 'next' | 'search' | 'send';
  onSubmitEditing?: () => void;
}) {
  const [focused, setFocused] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const canTogglePasswordVisibility = Boolean(secureTextEntry && showPasswordToggle);
  return (
    <View style={styles.field}>
      <Label required={required}>{label}</Label>
      <View>
        <TextInput
          accessibilityLabel={`${label}${required ? ', required' : ''}`}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder || `Enter ${label.toLowerCase()}`}
          placeholderTextColor="#87939c"
          secureTextEntry={secureTextEntry && !(canTogglePasswordVisibility && passwordVisible)}
          keyboardType={keyboardType || 'default'}
          multiline={multiline}
          autoCapitalize={autoCapitalize || 'sentences'}
          maxLength={maxLength}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          selectionColor={COLORS.blue}
          style={[
            styles.input,
            canTogglePasswordVisibility && styles.inputWithPasswordToggle,
            multiline && styles.multiline,
            focused && styles.inputFocused,
            error && styles.inputError,
          ]}
        />
        {canTogglePasswordVisibility ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={passwordVisible ? 'Hide password' : 'Show password'}
            onPress={() => setPasswordVisible((visible) => !visible)}
            style={({ pressed }) => [
              styles.passwordToggle,
              pressed && styles.controlPressed,
            ]}
          >
            <Text style={styles.passwordToggleText}>{passwordVisible ? 'Hide' : 'Show'}</Text>
          </Pressable>
        ) : null}
      </View>
      {error ? <Text accessibilityRole="alert" style={styles.fieldError}>{error}</Text> : null}
      {!error && hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
    </View>
  );
}

export function ChoiceField({
  label,
  value,
  options,
  onChange,
  required,
  searchable,
  placeholder,
  hint,
  error,
}: {
  label: string;
  value: string;
  options: readonly (readonly [string, string])[];
  onChange: (value: string) => void;
  required?: boolean;
  searchable?: boolean;
  placeholder?: string;
  hint?: string;
  error?: string;
}) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const canSearch = searchable ?? options.length > 5;
  const selectedLabel = options.find(([key]) => key === value)?.[1];
  const optionListHeight = Math.max(120, Math.min(360, windowHeight * 0.45));
  const filteredOptions = query.trim()
    ? options.filter(([, title]) => title.toLowerCase().includes(query.trim().toLowerCase()))
    : options;

  const close = () => {
    setOpen(false);
    setQuery('');
  };

  return (
    <View style={styles.field}>
      <Label required={required}>{label}</Label>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}${required ? ', required' : ''}: ${selectedLabel || placeholder || 'Select an option'}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.selector,
          open && styles.inputFocused,
          error && styles.inputError,
          pressed && styles.controlPressed,
        ]}
      >
        <Text numberOfLines={1} style={[styles.selectorText, !selectedLabel && styles.placeholder]}>
          {selectedLabel || placeholder || `Select ${label.toLowerCase()}`}
        </Text>
        <Text style={styles.selectorChevron}>⌄</Text>
      </Pressable>
      {error ? <Text accessibilityRole="alert" style={styles.fieldError}>{error}</Text> : null}
      {!error && hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
      <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
        <View style={styles.modalRoot}>
          <Pressable accessibilityLabel="Close selector" style={styles.modalBackdrop} onPress={close} />
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.modalKeyboard}
          >
            <View style={[styles.selectionSheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
              <View style={styles.sheetHeader}>
                <View style={styles.sheetHeading}>
                  <Text style={styles.sheetTitle}>{label}</Text>
                  <Text style={styles.sheetSubtitle}>
                    {canSearch ? 'Search and select an option' : 'Select an option'}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close selector"
                  onPress={close}
                  hitSlop={8}
                  style={styles.closeButton}
                >
                  <Text style={styles.closeButtonText}>×</Text>
                </Pressable>
              </View>
              {canSearch ? (
                <TextInput
                  accessibilityLabel={`Search ${label.toLowerCase()}`}
                  value={query}
                  onChangeText={setQuery}
                  placeholder={`Search ${label.toLowerCase()}`}
                  placeholderTextColor="#87939c"
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="search"
                  style={styles.searchInput}
                />
              ) : null}
              <FlatList
                data={filteredOptions}
                keyExtractor={([key]) => key}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                style={[styles.optionList, { height: optionListHeight }]}
                ListEmptyComponent={<Text style={styles.emptyOptions}>No matching options.</Text>}
                renderItem={({ item: [key, title] }) => {
                  const selected = value === key;
                  return (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => {
                        onChange(key);
                        close();
                      }}
                      style={({ pressed }) => [
                        styles.option,
                        selected && styles.selectedOption,
                        pressed && styles.controlPressed,
                      ]}
                    >
                      <Text style={[styles.optionText, selected && styles.selectedOptionText]}>{title}</Text>
                      {selected ? <Text style={styles.selectedCheck}>✓</Text> : null}
                    </Pressable>
                  );
                }}
              />
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </View>
  );
}

type DateTimeFieldProps = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  mode?: 'date' | 'datetime';
  placeholder?: string;
  required?: boolean;
  clearable?: boolean;
  hint?: string;
  error?: string;
};

function parsePickerDate(value: string) {
  const parts = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(value);
  if (parts) {
    const parsed = new Date(
      Number(parts[1]),
      Number(parts[2]) - 1,
      Number(parts[3]),
      Number(parts[4] || 0),
      Number(parts[5] || 0),
    );
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

function formatPickerValue(date: Date, mode: 'date' | 'datetime') {
  const pad = (part: number) => String(part).padStart(2, '0');
  const datePart = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return mode === 'date' ? datePart : `${datePart}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatPickerLabel(value: string, mode: 'date' | 'datetime') {
  if (!value) return '';
  const validFormat = mode === 'date'
    ? /^\d{4}-\d{2}-\d{2}$/.test(value)
    : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value);
  if (!validFormat) return value;
  const date = parsePickerDate(value);
  if (Number.isNaN(date.getTime())) return value;
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  if (date.getFullYear() !== year || date.getMonth() + 1 !== month || date.getDate() !== day) return value;
  if (mode === 'datetime') {
    const [hour, minute] = value.slice(11).split(':').map(Number);
    if (hour > 23 || minute > 59) return value;
  }
  const dateLabel = date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  return mode === 'date'
    ? dateLabel
    : `${dateLabel} · ${date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`;
}

export function DateTimeField({
  label,
  value,
  onChangeText,
  mode = 'date',
  placeholder,
  required,
  clearable,
  hint,
  error,
}: DateTimeFieldProps) {
  const insets = useSafeAreaInsets();
  const [iosOpen, setIosOpen] = useState(false);
  const [androidMode, setAndroidMode] = useState<'date' | 'time' | null>(null);
  const [draftDate, setDraftDate] = useState(() => parsePickerDate(value));
  const [focused, setFocused] = useState(false);
  const displayValue = formatPickerLabel(value, mode);

  const openPicker = () => {
    setDraftDate(parsePickerDate(value));
    if (Platform.OS === 'ios') setIosOpen(true);
    else if (Platform.OS === 'android') setAndroidMode('date');
  };

  const commit = (date: Date) => {
    onChangeText(formatPickerValue(date, mode));
    setIosOpen(false);
    setAndroidMode(null);
    setFocused(false);
  };

  const dismissIOS = () => {
    setIosOpen(false);
    setFocused(false);
  };

  const handleAndroidChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    if (event.type !== 'set' || !selectedDate) {
      setAndroidMode(null);
      setFocused(false);
      return;
    }

    if (mode === 'datetime' && androidMode === 'date') {
      setDraftDate(selectedDate);
      setAndroidMode('time');
      return;
    }

    if (mode === 'datetime' && androidMode === 'time') {
      const combined = new Date(draftDate);
      combined.setHours(selectedDate.getHours(), selectedDate.getMinutes(), 0, 0);
      commit(combined);
      return;
    }

    commit(selectedDate);
  };

  return (
    <View style={styles.field}>
      <Label required={required}>{label}</Label>
      {Platform.OS === 'web' ? (
        <TextInput
          accessibilityLabel={`${label}${required ? ', required' : ''}`}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder || (mode === 'date' ? 'YYYY-MM-DD' : 'YYYY-MM-DDTHH:mm')}
          placeholderTextColor="#87939c"
          autoCapitalize="none"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          selectionColor={COLORS.blue}
          style={[styles.input, focused && styles.inputFocused, error && styles.inputError]}
        />
      ) : (
        <View style={styles.dateControlRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${label}${required ? ', required' : ''}: ${displayValue || placeholder || 'Choose date'}`}
            onPress={() => {
              setFocused(true);
              openPicker();
            }}
            style={({ pressed }) => [
              styles.selector,
              styles.dateSelector,
              focused && styles.inputFocused,
              error && styles.inputError,
              pressed && styles.controlPressed,
            ]}
          >
            <Text numberOfLines={1} style={[styles.selectorText, !displayValue && styles.placeholder]}>
              {displayValue || placeholder || (mode === 'date' ? 'Choose date' : 'Choose date and time')}
            </Text>
            <Text style={styles.calendarGlyph}>▦</Text>
          </Pressable>
          {clearable && value ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Clear ${label.toLowerCase()}`}
              onPress={() => { onChangeText(''); setFocused(false); }}
              style={({ pressed }) => [styles.clearDateButton, pressed && styles.controlPressed]}
            >
              <Text style={styles.clearDateText}>Clear</Text>
            </Pressable>
          ) : null}
        </View>
      )}
      {error ? <Text accessibilityRole="alert" style={styles.fieldError}>{error}</Text> : null}
      {!error && hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}

      {Platform.OS === 'ios' ? (
        <Modal visible={iosOpen} transparent animationType="slide" onRequestClose={dismissIOS}>
          <View style={styles.modalRoot}>
            <Pressable accessibilityLabel="Close date picker" style={styles.modalBackdrop} onPress={dismissIOS} />
            <KeyboardAvoidingView behavior="padding" style={styles.modalKeyboard}>
              <View style={[styles.pickerSheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
                <View style={styles.sheetHeader}>
                  <View style={styles.sheetHeading}>
                    <Text style={styles.sheetTitle}>{label}</Text>
                    <Text style={styles.sheetSubtitle}>Select {mode === 'date' ? 'a date' : 'a date and time'}</Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Close date picker"
                    onPress={dismissIOS}
                    hitSlop={8}
                    style={styles.closeButton}
                  >
                    <Text style={styles.closeButtonText}>×</Text>
                  </Pressable>
                </View>
                <DateTimePicker
                  value={draftDate}
                  mode={mode}
                  display="spinner"
                  onChange={(_event, selectedDate) => {
                    if (selectedDate) setDraftDate(selectedDate);
                  }}
                  textColor={COLORS.ink}
                  accentColor={COLORS.blue}
                  style={styles.nativePicker}
                />
                <View style={styles.pickerActions}>
                  {clearable && value ? (
                    <Pressable accessibilityRole="button" onPress={() => { onChangeText(''); dismissIOS(); }} style={styles.clearPickerButton}>
                      <Text style={styles.clearPickerText}>Clear</Text>
                    </Pressable>
                  ) : <View style={styles.clearPickerButton} />}
                  <Pressable accessibilityRole="button" onPress={() => commit(draftDate)} style={styles.donePickerButton}>
                    <Text style={styles.donePickerText}>Done</Text>
                  </Pressable>
                </View>
              </View>
            </KeyboardAvoidingView>
          </View>
        </Modal>
      ) : androidMode ? (
        <DateTimePicker
          value={draftDate}
          mode={androidMode}
          display="default"
          onChange={handleAndroidChange}
        />
      ) : null}
    </View>
  );
}

export function ActionButton({
  title,
  onPress,
  disabled,
  secondary,
  danger,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
  danger?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      android_ripple={{ color: danger ? 'rgba(180, 35, 24, 0.12)' : 'rgba(32, 42, 50, 0.12)' }}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.secondaryButton,
        danger && styles.dangerButton,
        disabled && styles.disabled,
        pressed && !disabled && styles.buttonPressed,
      ]}
    >
      <Text style={[styles.buttonText, secondary && styles.secondaryText, danger && styles.dangerText]}>
        {title}
      </Text>
    </Pressable>
  );
}

export function Notice({ children, tone = 'error' }: { children: ReactNode; tone?: 'error' | 'success' }) {
  return (
    <View
      accessibilityRole={tone === 'error' ? 'alert' : 'text'}
      accessibilityLiveRegion={tone === 'error' ? 'assertive' : 'polite'}
      style={[styles.notice, tone === 'success' ? styles.successNotice : styles.errorNotice]}
    >
      <View style={[styles.noticeMark, tone === 'success' ? styles.successMark : styles.errorMark]}>
        <Text style={tone === 'success' ? styles.successMarkText : styles.errorMarkText}>{tone === 'success' ? '✓' : '!'}</Text>
      </View>
      <Text style={tone === 'success' ? styles.successText : styles.errorText}>{children}</Text>
    </View>
  );
}

export function Loading({ label = 'Loading...' }: { label?: string }) {
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={COLORS.ink} />
      <Text style={styles.subtitle}>{label}</Text>
    </View>
  );
}

export function SmallText({ children }: { children: ReactNode }) {
  return <Text style={styles.small}>{children}</Text>;
}

export function Pagination({
  page,
  pages,
  total,
  limit,
  onChange,
  disabled = false,
}: {
  page: number;
  pages: number;
  total: number;
  limit: number;
  onChange: (page: number) => void;
  disabled?: boolean;
}) {
  if (pages <= 1) return null;
  const first = total ? (page - 1) * limit + 1 : 0;
  const last = Math.min(page * limit, total);
  return (
    <View style={styles.pagination}>
      <Text style={styles.small}>Showing {first}–{last} of {total} · Page {page} of {pages}</Text>
      <View style={styles.paginationButtons}>
        <Pressable
          accessibilityRole="button"
          disabled={disabled || page <= 1}
          onPress={() => onChange(page - 1)}
          style={[styles.pageButton, (disabled || page <= 1) && styles.disabled]}
        >
          <Text style={styles.pageText}>Previous</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={disabled || page >= pages}
          onPress={() => onChange(page + 1)}
          style={[styles.pageButton, (disabled || page >= pages) && styles.disabled]}
        >
          <Text style={styles.pageText}>Next</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.canvas },
  scroll: { flex: 1 },
  content: { padding: 18, paddingBottom: 40, gap: 16 },
  heading: { gap: 5, marginBottom: 3 },
  title: { color: COLORS.ink, fontSize: 25, fontWeight: '800', letterSpacing: -0.5 },
  subtitle: { color: COLORS.muted, fontSize: 14, lineHeight: 20 },
  card: {
    backgroundColor: COLORS.paper,
    borderColor: COLORS.line,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    gap: 12,
    shadowColor: COLORS.ink,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.035,
    shadowRadius: 10,
    elevation: 1,
  },
  label: { color: COLORS.ink, fontWeight: '700', fontSize: 13, marginBottom: 6 },
  required: { color: COLORS.red, fontWeight: '900' },
  field: { gap: 3 },
  input: { minHeight: 50, borderWidth: 1, borderColor: COLORS.line, backgroundColor: '#fbfcfe', borderRadius: 12, paddingHorizontal: 13, paddingVertical: 11, color: COLORS.ink, fontSize: 15 },
  inputWithPasswordToggle: { paddingRight: 70 },
  passwordToggle: { position: 'absolute', top: 0, right: 2, bottom: 0, minWidth: 60, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  passwordToggleText: { color: COLORS.blue, fontSize: 13, fontWeight: '700' },
  inputFocused: { borderColor: COLORS.blue, borderWidth: 1.5, shadowColor: COLORS.blue, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.12, shadowRadius: 4, elevation: 1 },
  inputError: { borderColor: COLORS.red },
  multiline: { minHeight: 92, textAlignVertical: 'top' },
  fieldHint: { color: COLORS.muted, fontSize: 12, lineHeight: 17, paddingTop: 1 },
  fieldError: { color: COLORS.red, fontSize: 12, lineHeight: 17, paddingTop: 1 },
  selector: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderWidth: 1, borderColor: COLORS.line, backgroundColor: '#fbfcfe', borderRadius: 12, paddingHorizontal: 13, paddingVertical: 10 },
  selectorText: { flex: 1, color: COLORS.ink, fontSize: 15, fontWeight: '600' },
  placeholder: { color: '#87939c', fontWeight: '400' },
  selectorChevron: { color: COLORS.muted, fontSize: 21, lineHeight: 23, fontWeight: '700' },
  controlPressed: { opacity: 0.68 },
  dateControlRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dateSelector: { flex: 1 },
  calendarGlyph: { color: COLORS.blue, fontSize: 18, fontWeight: '700' },
  clearDateButton: { minHeight: 46, justifyContent: 'center', paddingHorizontal: 8 },
  clearDateText: { color: COLORS.blue, fontSize: 12, fontWeight: '700' },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  modalBackdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(19, 30, 39, 0.42)' },
  modalKeyboard: { justifyContent: 'flex-end' },
  selectionSheet: { maxHeight: '85%', minHeight: 220, backgroundColor: COLORS.paper, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 18, paddingTop: 18, gap: 12 },
  pickerSheet: { backgroundColor: COLORS.paper, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 18, paddingTop: 18, gap: 10 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  sheetHeading: { flex: 1, gap: 3 },
  sheetTitle: { color: COLORS.ink, fontSize: 18, fontWeight: '800' },
  sheetSubtitle: { color: COLORS.muted, fontSize: 12 },
  closeButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: '#f1f4f5' },
  closeButtonText: { color: COLORS.ink, fontSize: 23, lineHeight: 25, fontWeight: '600' },
  searchInput: { minHeight: 48, borderWidth: 1, borderColor: COLORS.line, borderRadius: 10, paddingHorizontal: 12, color: COLORS.ink, fontSize: 15, backgroundColor: '#fafbfb' },
  optionList: { flexShrink: 1 },
  option: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.line, paddingHorizontal: 10 },
  selectedOption: { backgroundColor: '#edf3fc' },
  optionText: { flex: 1, color: COLORS.ink, fontSize: 14 },
  selectedOptionText: { color: COLORS.blue, fontWeight: '800' },
  selectedCheck: { color: COLORS.blue, fontSize: 16, fontWeight: '900', paddingLeft: 12 },
  emptyOptions: { color: COLORS.muted, fontSize: 14, textAlign: 'center', padding: 20 },
  nativePicker: { alignSelf: 'stretch' },
  pickerActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  clearPickerButton: { minWidth: 72, minHeight: 44, justifyContent: 'center' },
  clearPickerText: { color: COLORS.blue, fontSize: 14, fontWeight: '700' },
  donePickerButton: { minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 10, backgroundColor: COLORS.ink, paddingHorizontal: 20 },
  donePickerText: { color: COLORS.paper, fontSize: 14, fontWeight: '800' },
  button: { minHeight: 50, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.ink, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, overflow: 'hidden' },
  secondaryButton: { backgroundColor: COLORS.paper, borderColor: COLORS.line, borderWidth: 1 },
  dangerButton: { backgroundColor: '#fff2f0', borderColor: '#f4c7c3', borderWidth: 1 },
  buttonText: { color: COLORS.paper, fontSize: 14, fontWeight: '800' },
  secondaryText: { color: COLORS.ink },
  dangerText: { color: COLORS.red },
  disabled: { opacity: 0.55 },
  buttonPressed: { opacity: 0.78, transform: [{ scale: 0.99 }] },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, borderRadius: 11, padding: 12 },
  errorNotice: { backgroundColor: '#fff2f0', borderColor: '#f4c7c3', borderWidth: 1 },
  successNotice: { backgroundColor: '#eaf7ef', borderColor: '#c4e7d0', borderWidth: 1 },
  noticeMark: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center', borderRadius: 10, marginTop: 1 },
  errorMark: { backgroundColor: '#f8d7d4' },
  successMark: { backgroundColor: '#ccebd6' },
  errorMarkText: { color: COLORS.red, fontSize: 13, fontWeight: '900' },
  successMarkText: { color: COLORS.green, fontSize: 12, fontWeight: '900' },
  errorText: { flex: 1, color: COLORS.red, fontSize: 14 },
  successText: { flex: 1, color: COLORS.green, fontSize: 14 },
  loading: { padding: 28, alignItems: 'center', gap: 12 },
  small: { color: COLORS.muted, fontSize: 13, lineHeight: 19 },
  pagination: { padding: 14, gap: 12, borderWidth: 1, borderColor: COLORS.line, borderRadius: 14, backgroundColor: COLORS.paper },
  paginationButtons: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  pageButton: { minHeight: 42, borderRadius: 9, borderWidth: 1, borderColor: COLORS.line, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: COLORS.paper },
  pageText: { color: COLORS.ink, fontWeight: '700', fontSize: 13 },
});
