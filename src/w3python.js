// W3Schools runs editor.save() before executing the hidden textarea's value.
for (const action of ["read", "apply"]) {
  document.addEventListener("textcode:" + action, (event) => {
    const field = event.target,
      cm = window.editor;
    if (field.id !== "textareaCode" || cm?.getTextArea?.() !== field) return;
    if (action === "apply") {
      cm.setValue(field.value);
      cm.focus();
    }
    cm.save();
    event.preventDefault();
  });
}
