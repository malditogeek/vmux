import { fireEvent, render, screen } from '@testing-library/preact'
import { describe, expect, it, vi } from 'vitest'
import { EditableName } from './EditableName.tsx'

function renderName() {
  const onRename = vi.fn()
  render(<EditableName name="K3FP" onRename={onRename} />)
  return { onRename }
}

const startEditing = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Edit name: K3FP' }))
  return screen.getByLabelText('Your name') as HTMLInputElement
}

describe('editable name', () => {
  it('shows the name with a pencil to edit it', () => {
    renderName()
    const edit = screen.getByRole('button', { name: 'Edit name: K3FP' })
    expect(edit.textContent).toBe('K3FP')
    expect(edit.querySelector('svg')).toBeTruthy()
    expect(screen.queryByLabelText('Your name')).toBeNull()
  })

  it('turns into a field holding the name, in place', () => {
    renderName()
    const field = startEditing()
    expect(field.value).toBe('K3FP')
    expect(field.maxLength).toBe(24)
    expect(screen.queryByRole('button', { name: 'Edit name: K3FP' })).toBeNull()
  })

  it('tells 1Password the field is not one to fill in', () => {
    renderName()
    expect(startEditing().hasAttribute('data-1p-ignore')).toBe(true)
  })

  it('renames when the new name is confirmed', () => {
    const { onRename } = renderName()
    const field = startEditing()
    fireEvent.input(field, { target: { value: '  Ana ' } })
    fireEvent.submit(field)
    expect(onRename).toHaveBeenCalledWith('Ana')
    expect(screen.queryByLabelText('Your name')).toBeNull()
  })

  it('renames when leaving the field', () => {
    const { onRename } = renderName()
    const field = startEditing()
    fireEvent.input(field, { target: { value: 'Ana' } })
    fireEvent.blur(field)
    expect(onRename).toHaveBeenCalledWith('Ana')
  })

  it('keeps the old name when the field is left empty', () => {
    const { onRename } = renderName()
    const field = startEditing()
    fireEvent.input(field, { target: { value: '   ' } })
    fireEvent.submit(field)
    expect(onRename).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Edit name: K3FP' })).toBeTruthy()
  })

  it('keeps the old name on Escape', () => {
    const { onRename } = renderName()
    const field = startEditing()
    fireEvent.input(field, { target: { value: 'Ana' } })
    fireEvent.keyDown(field, { key: 'Escape' })
    expect(onRename).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Edit name: K3FP' })).toBeTruthy()
  })
})
