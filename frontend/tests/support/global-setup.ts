import { sweepTestData } from './data';
export default async function globalSetup() {
  sweepTestData(); // leftovers of a crashed earlier run
}
