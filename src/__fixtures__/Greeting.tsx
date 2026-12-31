/** Component the tests leave unmocked, to exercise the not-mocked error. */
export function Greeting({name}: {name: string}) {
  return <h1>Hello, {name}</h1>;
}
