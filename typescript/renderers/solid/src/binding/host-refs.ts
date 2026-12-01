/*
 * Copyright 2026 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import {type ComponentNode, setValue} from '@a2ui/web_core';
import {type AccessibilityTargets, createAccessibilityTargets} from '@a2ui/web_core/universal';

type ElementRef = (element: Element | null) => void;

/** The accessibility targets of one node, and the refs a view marks them with. */
export interface HostRefs extends AccessibilityTargets {
  readonly accessibilityRef: ElementRef;
  readonly validationErrorsRef: ElementRef;
}

const hostRefs = new WeakMap<ComponentNode, HostRefs>();

/**
 * Returns the accessibility targets of `node`, shared by its host element
 * (which applies the ARIA attributes) and its view (which marks the elements).
 */
export function hostRefsOf(node: ComponentNode): HostRefs {
  let refs = hostRefs.get(node);
  if (!refs) {
    const targets = createAccessibilityTargets();
    refs = {
      ...targets,
      accessibilityRef: element => setValue(targets.target, element),
      validationErrorsRef: element => setValue(targets.errors, element),
    };
    hostRefs.set(node, refs);
  }
  return refs;
}
