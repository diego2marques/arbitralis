type AsyncTest = () => Promise<void> | void;

type RegisteredTest = {
  name: string;
  fn: AsyncTest;
};

const suiteStack: string[] = [];
const registeredTests: RegisteredTest[] = [];

export function describe(name: string, fn: () => void): void {
  suiteStack.push(name);

  try {
    fn();
  } finally {
    suiteStack.pop();
  }
}

export function it(name: string, fn: AsyncTest): void {
  const prefix = suiteStack.join(" > ");
  const fullName = prefix ? `${prefix} > ${name}` : name;
  registeredTests.push({
    name: fullName,
    fn
  });
}

export async function runAllTests(): Promise<void> {
  let passed = 0;

  for (const test of registeredTests) {
    try {
      await test.fn();
      process.stdout.write(`PASS ${test.name}\n`);
      passed += 1;
    } catch (error) {
      process.stderr.write(`FAIL ${test.name}\n`);
      throw error;
    }
  }

  process.stdout.write(`\n${passed} tests passed.\n`);
}
