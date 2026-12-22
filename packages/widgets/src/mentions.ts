// SPDX-License-Identifier: MIT
/** The text box that takes mentions, where it asks who may be named, and a stored text as a person reads it. */
export { MentionTextarea, type MentionTextareaProps } from './families/forms/MentionTextarea.js';
export { mentionText, type MentionPerson } from './families/forms/mentions.js';
export { PeopleSourceProvider, PersonNamesProvider, createPersonNames, usePeopleSource, type PeopleSource, type PersonNames } from './families/forms/people-source.js';
