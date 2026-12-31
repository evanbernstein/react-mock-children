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
