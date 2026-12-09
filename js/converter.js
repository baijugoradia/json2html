
/* ========================================
   JSON TO GO CONVERTER ENGINE
======================================== */

(function () {
  "use strict";

  const GO_KEYWORDS = new Set([
    "break", "default", "func", "interface", "select",
    "case", "defer", "go", "map", "struct",
    "chan", "else", "goto", "package", "switch",
    "const", "fallthrough", "if", "range", "type",
    "continue", "for", "import", "return", "var"
  ]);

  const INITIALISMS = new Set([
    "ID", "URL", "URI", "HTTP", "HTTPS", "API",
    "JSON", "XML", "HTML", "SQL", "UUID", "IP",
    "TCP", "UDP", "DNS", "SSH", "TLS", "OS", "DB",
    "CPU", "GPU", "RAM", "EOF"
  ]);

  // Convert a word into an exported Go identifier.
  function toGoName(value) {
    const words = String(value)
      .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
      .replace(/([A-Z])([A-Z][a-z])/g, "$1 $2")
      .match(/[a-zA-Z0-9]+/g) || [];

    let name = words.map(word => {
      const upper = word.toUpperCase();

      if (INITIALISMS.has(upper)) {
        return upper;
      }

      return word.charAt(0).toUpperCase() +
        word.slice(1).toLowerCase();
    }).join("");

    if (!name) name = "Field";

    if (/^[0-9]/.test(name)) {
      name = "Field" + name;
    }

    if (GO_KEYWORDS.has(name)) {
      name += "Field";
    }

    return name;
  }

  // Create an empty schema node.
  function createNode(kind) {
    const node = {
      kind: kind,
      types: new Set([kind]),
      props: new Map(),
      item: null
    };

    return node;
  }

  // Infer a schema from any JavaScript value.
  function inferNode(value) {
    if (value === null) {
      return createNode("null");
    }

    if (Array.isArray(value)) {
      const node = createNode("array");

      if (value.length === 0) {
        node.item = null;
      } else {
        node.item = inferNode(value[0]);

        for (let i = 1; i < value.length; i++) {
          node.item = mergeNodes(
            node.item,
            inferNode(value[i])
          );
        }
      }

      return node;
    }

    if (typeof value === "object") {
      const node = createNode("object");

      Object.entries(value).forEach(([key, item]) => {
        node.props.set(key, inferNode(item));
      });

      return node;
    }

    if (typeof value === "string") {
      return createNode("string");
    }

    if (typeof value === "boolean") {
      return createNode("bool");
    }

    if (typeof value === "number") {
      return createNode(
        Number.isInteger(value) &&
        Number.isSafeInteger(value)
          ? "integer"
          : "float"
      );
    }

    return createNode("any");
  }

  // Merge two schemas. Useful for heterogeneous arrays.
  function mergeNodes(a, b) {
    if (!a) return b;
    if (!b) return a;

    if (a.kind === "any" || b.kind === "any") {
      return createNode("any");
    }

    if (a.kind === "null") {
      return b.kind === "null"
        ? createNode("null")
        : createNode("any");
    }

    if (b.kind === "null") {
      return createNode("any");
    }

    if (a.kind === "integer" && b.kind === "float") {
      return createNode("float");
    }

    if (a.kind === "float" && b.kind === "integer") {
      return createNode("float");
    }

    if (a.kind !== b.kind) {
      return createNode("any");
    }

    if (a.kind === "array") {
      const result = createNode("array");
      result.item = mergeNodes(a.item, b.item);
      return result;
    }

    if (a.kind === "object") {
      const result = createNode("object");

      const keys = new Set([
        ...a.props.keys(),
        ...b.props.keys()
      ]);

      for (const key of keys) {
        const left = a.props.get(key);
        const right = b.props.get(key);

        if (left && right) {
          result.props.set(
            key,
            mergeNodes(left, right)
          );
        } else {
          // Missing in one sample: retain its observed type.
          result.props.set(key, left || right);
        }
      }

      return result;
    }

    return createNode(a.kind);
  }

  // Map inferred JSON types to Go types.
  function primitiveType(node) {
    if (!node) return "any";

    switch (node.kind) {
      case "string":
        return "string";

      case "integer":
        return "int64";

      case "float":
        return "float64";

      case "bool":
        return "bool";

      case "null":
      case "any":
        return "any";

      default:
        return "any";
    }
  }

  // Generate a Go struct field tag.
  function createJSONTag(key) {
    const tag = "json:" + JSON.stringify(key);

    // Raw Go string literals cannot contain backticks.
    if (tag.includes("`")) {
      return JSON.stringify(tag);
    }

    return "`" + tag + "`";
  }

  // Convert schema nodes into Go source.
  function generateGo(schema, options = {}) {
    const rootName = toGoName(options.rootName || "Root");

    const packageName = String(
      options.packageName || "main"
    ).trim();

    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(packageName)) {
      throw new Error("Invalid Go package name.");
    }

    const definitions = [];
    const usedStructNames = new Set();

    // Ensure struct names are globally unique.
    function uniqueStructName(name) {
      const base = toGoName(name);
      let result = base;
      let index = 2;

      while (usedStructNames.has(result)) {
        result = base + index;
        index++;
      }

      usedStructNames.add(result);
      return result;
    }

    // Resolve a schema node to a Go type.
    function resolveType(node, suggestedName) {
      if (!node) return "[]any";

      if (node.kind === "object") {
        return generateStruct(node, suggestedName);
      }

      if (node.kind === "array") {
        if (!node.item) return "[]any";

        return "[]" + resolveType(
          node.item,
          suggestedName + "Item"
        );
      }

      return primitiveType(node);
    }

    // Generate a nested struct definition.
    function generateStruct(node, suggestedName) {
      const structName = uniqueStructName(suggestedName);

      const fields = [];
      const usedFieldNames = new Set();

      for (const [key, value] of node.props.entries()) {
        let fieldName = toGoName(key);
        const baseName = fieldName;
        let suffix = 2;

        while (usedFieldNames.has(fieldName)) {
          fieldName = baseName + suffix;
          suffix++;
        }

        usedFieldNames.add(fieldName);

        const fieldType = resolveType(
          value,
          structName + fieldName
        );

        fields.push(
          "    " + fieldName + " " +
          fieldType + " " +
          createJSONTag(key)
        );
      }

      let definition;

      if (fields.length === 0) {
        definition = "type " + structName + " struct {}";
      } else {
        definition =
          "type " + structName + " struct {\n" +
          fields.join("\n") +
          "\n}";
      }

      // Nested definitions are generated before their parent.
      definitions.push(definition);

      return structName;
    }

    const actualRootName = resolveType(
      schema,
      rootName
    );

    if (schema.kind !== "object") {
      throw new Error(
        "The root JSON value must be an object. " +
        "Use an object as the top-level JSON value."
      );
    }

    const output = [
      "package " + packageName,
      "",
      ...definitions,
      ""
    ].join("\n");

    return {
      code: output,
      rootName: actualRootName
    };
  }

  // Public API.
  window.JSONToGo = {
    inferNode,
    mergeNodes,
    generateGo,
    toGoName
  };

})();
