import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { color, font, label as labelStyle, radius, space } from '../../theme';

interface TextFieldProps extends TextInputProps {
  label: string;
  hint?: string;
  /** Room codes and timecodes read better in mono, widely tracked. */
  mono?: boolean;
}

export function TextField({
  label,
  hint,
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
        style={[styles.input, mono && styles.inputMono, focused && styles.inputFocused, style]}
      />
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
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
    backgroundColor: color.panel,
    paddingHorizontal: space.md,
    color: color.bone,
    fontFamily: font.sans,
    fontSize: 16,
  },
  inputMono: {
    fontFamily: font.mono,
    fontSize: 22,
    letterSpacing: 6,
    textAlign: 'center',
  },
  inputFocused: { borderColor: color.amber },
  hint: {
    marginTop: space.sm,
    color: color.boneFaint,
    fontFamily: font.sans,
    fontSize: 12,
  },
});
