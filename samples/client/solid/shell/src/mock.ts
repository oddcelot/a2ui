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

/**
 * A mock restaurant finder that answers in A2UI v1.0, so the shell runs without an agent.
 *
 * It follows the restaurant finder sample agent's flow: a list of restaurants, a booking form
 * when the user picks one, and a confirmation when the user submits the form. Titles are
 * Markdown headings, as the v1.0 `Text` component has no heading variants.
 */

import type {Agent, OutboundEnvelope, Turn} from './agent';

const VERSION = '1.0';
const CATALOG_ID = 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json';

/** How long the mock waits between the messages of a reply, to show streaming. */
const STREAM_DELAY_MS = 250;

type A2uiMessage = Record<string, unknown>;

const RESTAURANTS = [
  {
    name: "Xi'an Famous Foods",
    detail: 'Spicy and savory hand-pulled noodles.',
    imageUrl: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=400',
    rating: '★★★★☆',
    address: '81 St Marks Pl, New York, NY 10003',
  },
  {
    name: 'Han Dynasty',
    detail: 'Authentic Szechuan cuisine.',
    imageUrl: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=400',
    rating: '★★★★☆',
    address: '90 3rd Ave, New York, NY 10003',
  },
  {
    name: 'RedFarm',
    detail: 'Modern Chinese with a farm-to-table approach.',
    imageUrl: 'https://images.unsplash.com/photo-1563245372-f21724e3856d?w=400',
    rating: '★★★★☆',
    address: '529 Hudson St, New York, NY 10014',
  },
  {
    name: 'Mott 32',
    detail: 'Upscale Cantonese dining.',
    imageUrl: 'https://images.unsplash.com/photo-1552566626-52f8b828add9?w=400',
    rating: '★★★★★',
    address: '111 W 57th St, New York, NY 10019',
  },
  {
    name: 'Hwa Yuan Szechuan',
    detail: 'Famous for its cold noodles with sesame sauce.',
    imageUrl: 'https://images.unsplash.com/photo-1555126634-323283e090fa?w=400',
    rating: '★★★★☆',
    address: '40 E Broadway, New York, NY 10002',
  },
];

function surface(
  surfaceId: string,
  components: Record<string, unknown>[],
  value: Record<string, unknown>,
): A2uiMessage[] {
  return [
    {version: VERSION, createSurface: {surfaceId, catalogId: CATALOG_ID}},
    {version: VERSION, updateComponents: {surfaceId, components}},
    {version: VERSION, updateDataModel: {surfaceId, value}},
  ];
}

/** The reply to a search: a list of restaurants, each with a "Book Now" button. */
export function restaurantListMessages(): A2uiMessage[] {
  return surface(
    'default',
    [
      {id: 'root', component: 'Column', children: ['title_heading', 'item_list']},
      {id: 'title_heading', component: 'Text', text: {'@path': '/title'}},
      {
        id: 'item_list',
        component: 'List',
        direction: 'vertical',
        children: {componentId: 'item_card_template', path: '/items'},
      },
      {id: 'item_card_template', component: 'Card', child: 'card_layout'},
      {id: 'card_layout', component: 'Row', children: ['template_image', 'card_details']},
      {id: 'template_image', component: 'Image', url: {'@path': 'imageUrl'}, weight: 1},
      {
        id: 'card_details',
        component: 'Column',
        children: ['template_name', 'template_rating', 'template_detail', 'template_book_button'],
        weight: 2,
      },
      {id: 'template_name', component: 'Text', text: {'@path': 'name'}},
      {id: 'template_rating', component: 'Text', text: {'@path': 'rating'}},
      {id: 'template_detail', component: 'Text', text: {'@path': 'detail'}},
      {
        id: 'template_book_button',
        component: 'Button',
        child: 'book_now_text',
        variant: 'primary',
        action: {
          event: {
            name: 'book_restaurant',
            context: {
              restaurantName: {'@path': 'name'},
              imageUrl: {'@path': 'imageUrl'},
              address: {'@path': 'address'},
            },
          },
        },
      },
      {id: 'book_now_text', component: 'Text', text: 'Book Now'},
    ],
    {title: '# Top 5 Chinese Restaurants in New York', items: RESTAURANTS},
  );
}

/** The reply to "Book Now": a booking form for the restaurant. */
export function bookingFormMessages(
  restaurantName: string,
  imageUrl: string,
  address: string,
): A2uiMessage[] {
  return surface(
    'booking-form',
    [
      {
        id: 'root',
        component: 'Column',
        children: [
          'booking_title',
          'restaurant_image',
          'restaurant_address',
          'party_size_field',
          'datetime_field',
          'dietary_field',
          'submit_button',
        ],
      },
      {id: 'booking_title', component: 'Text', text: {'@path': '/title'}},
      {id: 'restaurant_image', component: 'Image', url: {'@path': '/imageUrl'}},
      {id: 'restaurant_address', component: 'Text', text: {'@path': '/address'}},
      {
        id: 'party_size_field',
        component: 'TextField',
        label: 'Party Size',
        value: {'@path': '/partySize'},
        variant: 'number',
      },
      {
        id: 'datetime_field',
        component: 'DateTimeInput',
        label: 'Date & Time',
        value: {'@path': '/reservationTime'},
        enableDate: true,
        enableTime: true,
      },
      {
        id: 'dietary_field',
        component: 'TextField',
        label: 'Dietary Requirements',
        value: {'@path': '/dietary'},
      },
      {
        id: 'submit_button',
        component: 'Button',
        child: 'submit_reservation_text',
        variant: 'primary',
        action: {
          event: {
            name: 'submit_booking',
            context: {
              restaurantName: {'@path': '/restaurantName'},
              partySize: {'@path': '/partySize'},
              reservationTime: {'@path': '/reservationTime'},
              dietary: {'@path': '/dietary'},
              imageUrl: {'@path': '/imageUrl'},
            },
          },
        },
      },
      {id: 'submit_reservation_text', component: 'Text', text: 'Submit Reservation'},
    ],
    {
      title: `## Book a Table at ${restaurantName}`,
      address,
      restaurantName,
      partySize: '2',
      reservationTime: '',
      dietary: '',
      imageUrl,
    },
  );
}

/** The reply to "Submit Reservation": a confirmation card. */
export function confirmationMessages(
  restaurantName: string,
  partySize: string,
  reservationTime: string,
  dietary: string,
  imageUrl: string,
): A2uiMessage[] {
  return surface(
    'confirmation',
    [
      {id: 'root', component: 'Card', child: 'confirmation_column'},
      {
        id: 'confirmation_column',
        component: 'Column',
        children: [
          'confirm_title',
          'confirm_image',
          'divider1',
          'confirm_details',
          'divider2',
          'confirm_dietary',
          'divider3',
          'confirm_text',
        ],
      },
      {id: 'confirm_title', component: 'Text', text: {'@path': '/title'}},
      {id: 'confirm_image', component: 'Image', url: {'@path': '/imageUrl'}},
      {id: 'confirm_details', component: 'Text', text: {'@path': '/bookingDetails'}},
      {id: 'confirm_dietary', component: 'Text', text: {'@path': '/dietaryRequirements'}},
      {
        id: 'confirm_text',
        component: 'Text',
        text: 'We look forward to seeing you!',
      },
      {id: 'divider1', component: 'Divider'},
      {id: 'divider2', component: 'Divider'},
      {id: 'divider3', component: 'Divider'},
    ],
    {
      title: `## Booking Confirmed at ${restaurantName}`,
      bookingDetails: `${partySize} people at ${reservationTime || 'TBD'}`,
      dietaryRequirements: dietary
        ? `Dietary Requirements: ${dietary}`
        : 'No dietary requirements specified',
      imageUrl,
    },
  );
}

/** The mock's reply to one turn: text for the status line, and A2UI messages. */
export function mockReply(turn: Turn): {text: string; messages: A2uiMessage[]} {
  const action = turn.envelopes
    .map((envelope: OutboundEnvelope) => envelope.action as Record<string, unknown> | undefined)
    .find(found => found !== undefined);
  const context = (action?.context ?? {}) as Record<string, unknown>;
  const field = (key: string, fallback = '') => String(context[key] ?? fallback);

  if (action?.name === 'book_restaurant') {
    return {
      text: `Here is the booking form for ${field('restaurantName', 'the restaurant')}.`,
      messages: bookingFormMessages(
        field('restaurantName', 'Restaurant'),
        field('imageUrl'),
        field('address'),
      ),
    };
  }
  if (action?.name === 'submit_booking') {
    return {
      text: 'Your table is booked.',
      messages: confirmationMessages(
        field('restaurantName', 'Restaurant'),
        field('partySize', '2'),
        field('reservationTime'),
        field('dietary'),
        field('imageUrl'),
      ),
    };
  }
  return {text: 'Here are some restaurants I found.', messages: restaurantListMessages()};
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/** An agent that answers from `mockReply`, streaming one message at a time. */
export function createMockAgent(): Agent {
  return {
    name: 'Mock restaurant finder',
    version: VERSION,
    async send(turn, onEvent) {
      const reply = mockReply(turn);
      await delay(STREAM_DELAY_MS);
      onEvent({kind: 'text', text: reply.text});
      for (const message of reply.messages) {
        await delay(STREAM_DELAY_MS);
        onEvent({kind: 'a2ui', message});
      }
    },
  };
}
