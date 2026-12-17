import assert from 'node:assert/strict';
import { createDrum, prepareFrame, validateLayout } from '../public/demo/engine/drums.js';

// Every option combination of an app's own options (zoom, motion and validation don't change frames).
export function optionStates(app) {
  // Free-text options keep their default; only fixed-value options are enumerated.
  const own = app.options.filter((option) => option.values && !['zoom', 'anim', 'marks'].includes(option.id));
  return own.reduce((states, option) => states.flatMap((state) => option.values.map(([value]) => ({ ...state, [option.id]: value }))),
    [{ ...app.defaults }]);
}

// A demo app: its layout fits its drums, and every view in every option has frames with one entry per
// row that ask only for flaps printed on the drums. Returns every frame, for app-specific checks.
export function checkApp(app, rows) {
  const drums = Object.fromEntries(Object.entries(app.drums).map(([id, definition]) => [id, createDrum(id, definition)]));
  validateLayout(app.layout, drums);
  assert.equal(app.layout.rows.length, rows, app.id + ' rows');
  const modules = app.layout.rows.reduce((total, row) => total + row.modules.length, 0);
  const frames = [];
  for (const state of optionStates(app)) {
    const views = app.createViews(state);
    assert(Object.hasOwn(views, app.defaults.view), app.id + ': default view exists');
    for (const [id, view] of Object.entries(views)) {
      assert(app.groups.some(([group]) => group === view.g), app.id + ' ' + id + ': unknown group');
      const model = view.build();
      assert(model.frames.length > 0, app.id + ' ' + id + ': has frames');
      assert((model.still || 0) < model.frames.length, app.id + ' ' + id + ': still frame exists');
      for (const frame of model.frames) {
        assert.equal(frame.length, rows, app.id + ' ' + id + ': one entry per row');
        const result = prepareFrame(frame, app.layout, drums);
        assert.deepEqual(result.issues, [], app.id + ' ' + JSON.stringify(state) + ' ' + id + ': every target must exist on its drum');
        assert.equal(result.targets.length, modules);
        frames.push(frame);
      }
    }
  }
  return frames;
}
