export type PickerProps = {
  title: string;
  onPick: (value: number, note?: string) => string;
  onSave?: (id: string) => Promise<number>;
  onClose?: () => void;
};

/** Child with callbacks that take arguments, return values and may be async or absent. */
export function Picker({title}: PickerProps) {
  return <h2>{title}</h2>;
}

/** A second component with the same props, for a parent with two children. */
export function OtherPicker(props: PickerProps) {
  return <Picker {...props} />;
}
