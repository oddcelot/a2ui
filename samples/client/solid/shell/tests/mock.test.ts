/*
 * Copyright 2026 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import {MessageProcessor} from '@a2ui/web_core';
import {basicCatalog} from '@a2ui/web_core/catalogs/basic/v1';
import {describe, expect, it} from 'vitest';

import {mockReply} from '../src/mock';

function process(messages: unknown[]) {
  const processor = new MessageProcessor([basicCatalog], () => {}, {version: '1.0'});
  const errors = processor.processMessagesWithErrors(messages);
  return {processor, errors};
}

describe('mock restaurant finder', () => {
  it('answers a search with a valid v1.0 restaurant list', () => {
    const reply = mockReply({text: 'Chinese food', envelopes: []});
    const {processor, errors} = process(reply.messages);
    expect(errors).toEqual([]);
    const surface = processor.model.getSurface('default');
    expect(surface?.dataModel.get('/items')).toHaveLength(5);
  });

  it('answers "Book Now" with a booking form for the restaurant', () => {
    const reply = mockReply({
      envelopes: [
        {
          version: '1.0',
          action: {name: 'book_restaurant', context: {restaurantName: 'RedFarm', address: 'NYC'}},
        },
      ],
    });
    const {processor, errors} = process(reply.messages);
    expect(errors).toEqual([]);
    const surface = processor.model.getSurface('booking-form');
    expect(surface?.dataModel.get('/title')).toBe('## Book a Table at RedFarm');
  });

  it('answers a submitted booking with a confirmation', () => {
    const reply = mockReply({
      envelopes: [
        {
          version: '1.0',
          action: {
            name: 'submit_booking',
            context: {restaurantName: 'RedFarm', partySize: '4', dietary: ''},
          },
        },
      ],
    });
    const {processor, errors} = process(reply.messages);
    expect(errors).toEqual([]);
    const surface = processor.model.getSurface('confirmation');
    expect(surface?.dataModel.get('/bookingDetails')).toBe('4 people at TBD');
  });
});
