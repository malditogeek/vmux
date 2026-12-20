const noComments = {
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          context.report({ loc: comment.loc, message: 'Express intent with names, not comments.' })
        }
      },
    }
  },
}

export default {
  meta: { name: 'vmux' },
  rules: { 'no-comments': noComments },
}
