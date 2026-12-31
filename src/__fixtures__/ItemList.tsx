import {Item} from './Item';
import {Panel} from './Panel';

/** Parent fixture rendering one keyed Item per label inside a Panel. */
export function ItemList({labels}: {labels: string[]}) {
  return (
    <div>
      <Panel title="Items">
        <ul>
          {labels.map((label) => (
            <Item key={label} label={label} onSelect={() => {}} />
          ))}
        </ul>
      </Panel>
    </div>
  );
}
