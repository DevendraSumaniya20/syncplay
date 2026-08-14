import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { color, label as labelStyle, radius, space, type } from '../../theme';

interface TextFieldProps extends TextInputProps {
  label: string;
  hint?: string;
  error?: string;
  /** Timecodes and codes read better in mono, widely tracked. */
  mono?: boolean;
}

/**
 * The label sits above the field, never inside it. A placeholder doing double
 * duty as a label takes the question away exactly when it is being answered.
 */
export function TextField({
  label,
  hint,
  error,
  mono = false,
  style,
  ...inputProps
}: TextFieldProps): React.JSX.Element {
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        {...inputProps}
        onFocus={event => {
          setFocused(true);
          inputProps.onFocus?.(event);
        }}
        onBlur={event => {
          setFocused(false);
          inputProps.onBlur?.(event);
        }}
        placeholderTextColor={color.boneFaint}
        style={[
          styles.input,
          mono && styles.inputMono,
          focused && styles.inputFocused,
          Boolean(error) && styles.inputError,
          style,
        ]}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {hint && !error ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { marginBottom: space.lg },
  label: { ...labelStyle, marginBottom: space.sm },
  input: {
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.panelRaised,
    paddingHorizontal: space.md,
    color: color.bone,
    fontFamily: type.body.fontFamily,
    fontSize: 16,
  },
  inputMono: {
    fontFamily: type.code.fontFamily,
    fontSize: type.code.fontSize,
    letterSpacing: type.code.letterSpacing,
    textAlign: 'center',
  },
  // Focus is warm: this device is the one doing the typing.
  inputFocused: { borderColor: color.you },
  inputError: { borderColor: color.alert },
  error: {
    marginTop: space.sm,
    ...type.body,
    fontSize: 13,
    color: color.alert,
  },
  hint: {
    marginTop: space.sm,
    ...type.body,
    fontSize: 13,
    color: color.boneFaint,
  },
});
