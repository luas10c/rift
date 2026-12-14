import { vi, describe, it, expect } from 'vitest'
import { screen, render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRef } from 'react'

import { Slot, Slottable, assignRef, composeRefs } from '#/components/Slot'

describe('Slot', () => {
  describe('basic rendering', () => {
    it('should render the child element in place of the Slot', () => {
      render(
        <Slot>
          <button>Click</button>
        </Slot>
      )

      expect(screen.getByRole('button', { name: /Click/i })).toBeInTheDocument()
    })

    it('should return null when there is no valid child', () => {
      const { container } = render(<Slot>{null}</Slot>)

      expect(container).toBeEmptyDOMElement()
    })

    it('should throw when more than one child is passed without Slottable', () => {
      expect(() =>
        render(
          <Slot>
            <span>A</span>
            <span>B</span>
          </Slot>
        )).toThrow('[Slot]')
    })
  })

  describe('props merging', () => {
    it('should forward Slot className to the child', () => {
      render(
        <Slot className="underline">
          <button>Label</button>
        </Slot>
      )

      expect(screen.getByRole('button')).toHaveClass('underline')
    })

    it('should concatenate Slot className with child className', () => {
      render(
        <Slot className="underline">
          <button className="italic">Label</button>
        </Slot>
      )

      const button = screen.getByRole('button')

      expect(button).toHaveClass('underline')
      expect(button).toHaveClass('italic')
    })

    it('should merge Slot style with child style, child takes precedence', () => {
      render(
        <Slot style={{ color: 'red', fontWeight: 'bold' }}>
          <button style={{ color: 'blue' }}>Label</button>
        </Slot>
      )

      expect(screen.getByRole('button')).toHaveStyle({
        color: 'blue',
        fontWeight: 'bold'
      })
    })

    it('should forward arbitrary attributes from Slot to the child', () => {
      render(
        <Slot data-testid="slot-attr">
          <button>Label</button>
        </Slot>
      )

      expect(screen.getByTestId('slot-attr')).toBeInTheDocument()
    })

    it('should give child props precedence over Slot props', () => {
      render(
        <Slot id="slot-id">
          <button id="child-id">Label</button>
        </Slot>
      )

      expect(screen.getByRole('button').id).toBe('child-id')
    })

    it('should not set className when both Slot and child className are empty strings', () => {
      render(
        <Slot className="">
          <button className="">Label</button>
        </Slot>
      )

      expect(screen.getByRole('button')).not.toHaveAttribute('class')
    })

    it('should not set className when only Slot className is an empty string', () => {
      render(
        <Slot className="">
          <button>Label</button>
        </Slot>
      )

      expect(screen.getByRole('button')).not.toHaveAttribute('class')
    })

    it('should preserve child style when Slot has no style', () => {
      render(
        <Slot>
          <button style={{ color: 'green' }}>Label</button>
        </Slot>
      )

      expect(screen.getByRole('button')).toHaveStyle({ color: 'green' })
    })

    it('should render a single valid element from conditional array children', () => {
      render(
        <Slot data-testid="cond">
          {false}
          <button>Conditional</button>
          {null}
        </Slot>
      )

      expect(screen.getByTestId('cond')).toHaveTextContent('Conditional')
    })

    it('should return null when child is a primitive text node', () => {
      const { container } = render(<Slot>plain text</Slot>)

      expect(container).toBeEmptyDOMElement()
    })
  })

  describe('event handler composition', () => {
    it('should call both child and Slot onClick handlers', async () => {
      const slotHandle = vi.fn()
      const childHandle = vi.fn()

      render(
        <Slot onClick={slotHandle}>
          <button onClick={childHandle}>Label</button>
        </Slot>
      )

      await userEvent.click(screen.getByRole('button'))

      expect(slotHandle).toHaveBeenCalledTimes(1)
      expect(childHandle).toHaveBeenCalledTimes(1)
    })

    it('should call child handler before Slot handler', async () => {
      const order: string[] = []

      render(
        <Slot onClick={() => order.push('slot')}>
          <button onClick={() => order.push('child')}>Label</button>
        </Slot>
      )

      await userEvent.click(screen.getByRole('button'))

      expect(order).toEqual(['child', 'slot'])
    })

    it('should work when only the Slot has a handler', async () => {
      const handle = vi.fn()

      render(
        <Slot onClick={handle}>
          <button>Label</button>
        </Slot>
      )

      await userEvent.click(screen.getByRole('button'))

      expect(handle).toHaveBeenCalledTimes(1)
    })

    it('should work when only the child has a handler', async () => {
      const handle = vi.fn()

      render(
        <Slot>
          <button onClick={handle}>Label</button>
        </Slot>
      )

      await userEvent.click(screen.getByRole('button'))

      expect(handle).toHaveBeenCalledTimes(1)
    })

    it('should preserve Slot handler when child passes undefined handler', async () => {
      const slotHandle = vi.fn()

      render(
        <Slot onClick={slotHandle}>
          <button onClick={undefined}>Label</button>
        </Slot>
      )

      await userEvent.click(screen.getByRole('button'))

      expect(slotHandle).toHaveBeenCalledTimes(1)
    })
  })

  describe('ref composition', () => {
    it('should forward the Slot ref to the child element', () => {
      const ref = createRef<HTMLButtonElement>()

      render(
        <Slot ref={ref as React.Ref<HTMLElement>}>
          <button>Label</button>
        </Slot>
      )

      expect(ref.current).toBeInstanceOf(HTMLButtonElement)
    })

    it('should compose Slot ref and child ref pointing to the same node', () => {
      const slotRef = createRef<HTMLButtonElement>()
      const childRef = createRef<HTMLButtonElement>()

      render(
        <Slot ref={slotRef as React.Ref<HTMLElement>}>
          <button ref={childRef}>Label</button>
        </Slot>
      )

      expect(slotRef.current).toBeInstanceOf(HTMLButtonElement)
      expect(childRef.current).toBeInstanceOf(HTMLButtonElement)
      expect(slotRef.current).toBe(childRef.current)
    })

    it('should support callback refs', () => {
      const callbackRef = vi.fn()

      render(
        <Slot ref={callbackRef}>
          <button>Label</button>
        </Slot>
      )

      expect(callbackRef).toHaveBeenCalledWith(expect.any(HTMLButtonElement))
    })

    it('should resolve child ref even when Slot has no ref', () => {
      const childRef = createRef<HTMLButtonElement>()

      render(
        <Slot>
          <button ref={childRef}>Label</button>
        </Slot>
      )

      expect(childRef.current).toBeInstanceOf(HTMLButtonElement)
    })

    it('should run React 19 ref cleanup functions and clear object refs on unmount', () => {
      const cleanup = vi.fn()
      const slotRef = vi.fn(() => cleanup)
      const childRef = createRef<HTMLButtonElement>()

      const { unmount } = render(
        <Slot ref={slotRef}>
          <button ref={childRef}>Label</button>
        </Slot>
      )

      expect(slotRef).toHaveBeenCalledWith(expect.any(HTMLButtonElement))
      expect(childRef.current).toBeInstanceOf(HTMLButtonElement)

      unmount()

      expect(cleanup).toHaveBeenCalledTimes(1)
      expect(childRef.current).toBeNull()
    })

    it('should skip nullish refs in composeRefs and assignRef', () => {
      const refObj = createRef<HTMLDivElement>()
      const composed = composeRefs<HTMLDivElement>(null, undefined, refObj)
      const div = document.createElement('div')

      composed(div)
      expect(refObj.current).toBe(div)

      assignRef(null, null)
      assignRef(refObj, null)
      expect(refObj.current).toBeNull()
    })
  })
})

describe('Slot with Slottable', () => {
  it('should render the element inside Slottable as the root', () => {
    render(
      <Slot>
        <Slottable>
          <a href="/home">Home</a>
        </Slottable>
      </Slot>
    )

    expect(screen.getByRole('link', { name: /Home/i })).toBeInTheDocument()
  })

  it('should keep Slottable siblings as children of the target element', () => {
    render(
      <Slot>
        <span data-testid="before">Before</span>
        <Slottable>
          <a href="/home">Home</a>
        </Slottable>
        <span data-testid="after">After</span>
      </Slot>
    )

    const link = screen.getByRole('link')

    expect(link).toContainElement(screen.getByTestId('before'))
    expect(link).toContainElement(screen.getByTestId('after'))
    expect(link).toHaveTextContent('BeforeHomeAfter')
  })

  it('should merge Slot props with the element inside Slottable', () => {
    render(
      <Slot className="underline">
        <Slottable>
          <a href="/home" className="italic">
            Home
          </a>
        </Slottable>
      </Slot>
    )

    const link = screen.getByRole('link')

    expect(link).toHaveClass('underline')
    expect(link).toHaveClass('italic')
  })

  it('should return null when the Slottable child is not a valid element', () => {
    const { container } = render(
      <Slot>
        <Slottable>{null}</Slottable>
      </Slot>
    )

    expect(container).toBeEmptyDOMElement()
  })

  it('should compose Slot handlers with the element inside Slottable', async () => {
    const slotHandle = vi.fn()
    const childHandle = vi.fn()

    render(
      <Slot onClick={slotHandle}>
        <Slottable>
          <button onClick={childHandle}>Label</button>
        </Slottable>
      </Slot>
    )

    await userEvent.click(screen.getByRole('button'))

    expect(slotHandle).toHaveBeenCalledTimes(1)
    expect(childHandle).toHaveBeenCalledTimes(1)
  })

  it('should preserve target element own children when Slottable has no siblings', () => {
    render(
      <Slot>
        <Slottable>
          <a href="/home">
            <span data-testid="inner">Inner</span>
          </a>
        </Slottable>
      </Slot>
    )

    expect(screen.getByTestId('inner')).toBeInTheDocument()
  })
})

describe('Slottable', () => {
  it('should render its children without a wrapper element', () => {
    render(
      <Slottable>
        <span>Text</span>
      </Slottable>
    )

    expect(screen.getByText('Text').tagName).toBe('SPAN')
  })
})
