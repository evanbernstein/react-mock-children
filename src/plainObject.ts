/**
 * Tells object literals from class instances, which must not be copied key by key because that loses
 * their class. An object without a prototype, such as the result of Object.groupBy, has none to lose.
 */
export function isPlainObject(value: unknown): value is Record<PropertyKey, unknown> {
  if (typeof value !== 'object' || value === null) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** The keys that equality compares: Object.keys leaves out the symbols. */
export function enumerableKeys(value: object): PropertyKey[] {
  return Reflect.ownKeys(value).filter((key) =>
    Object.prototype.propertyIsEnumerable.call(value, key),
  );
}
