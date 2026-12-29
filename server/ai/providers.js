// Compatibility surface for the answer engine. The implementation lives in
// ./model/, which knows how to reach every hosted or local provider; callers keep
// using the same four names they always have.
import { chatComplete, streamChat, embedTexts, ModelError } from "./model/index.js";

export { chatComplete, streamChat, embedTexts };
export const ProviderError = ModelError;
