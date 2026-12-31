import {useState} from 'react';
import {Picker} from './Picker';

/** Parent whose Picker callbacks change its own state, so tests can see an update land. */
export function PickerHost() {
  const [status, setStatus] = useState('idle');
  return (
    <>
      <output>{status}</output>
      <Picker
        title="Pick"
        onPick={(value, note = 'none') => {
          setStatus(`picked ${value} ${note}`);
          return `took ${value}`;
        }}
        onSave={async (id) => {
          await Promise.resolve();
          setStatus(`saved ${id}`);
          return id.length;
        }}
      />
    </>
  );
}
