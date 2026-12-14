import { vi, describe, it, expect } from 'vitest'
import { screen, render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { Button, buttonVariants } from '#/components/Button'

describe('Button Tests', () => {
  it('should renders correctly', () => {
    render(
      <Button type="button">
        <span>Aaa</span>
      </Button>
    )

    expect(screen.getByRole('button', { name: /Aaa/i })).toBeInTheDocument()
  })

  it('should be able clicks', async () => {
    const handle = vi.fn()

    render(
      <Button type="button" onClick={handle}>
        <span>Aaa</span>
      </Button>
    )

    await userEvent.click(screen.getByRole('button', { name: /Aaa/i }))

    expect(handle).toHaveBeenCalledTimes(1)
  })

  it('should not be clickable when disabled', async () => {
    const handle = vi.fn()

    render(
      <Button type="button" onClick={handle} disabled>
        <span>Aaa</span>
      </Button>
    )

    await userEvent.click(screen.getByRole('button', { name: /Aaa/i }))

    expect(handle).toHaveBeenCalledTimes(0)
  })

  it('should render child element instead of button when asChild is true', () => {
    render(
      <Button asChild>
        <a href="/home">Home</a>
      </Button>
    )

    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Home/i })).toBeInTheDocument()
  })

  it('should forward button className to child element', () => {
    render(
      <Button asChild variant="primary" size="lg">
        <a href="/home">Home</a>
      </Button>
    )

    const link = screen.getByRole('link', { name: /Home/i })

    expect(link.className).toContain('bg-(--button-primary-background)')
    expect(link.className).toContain('text-(--button-primary-foreground)')
    expect(link.className).toMatch(/h-10/)
  })

  it('uses theme tokens for secondary, outline, and ghost variants', () => {
    const { rerender } = render(<Button variant="secondary">Secondary</Button>)
    expect(screen.getByRole('button', { name: 'Secondary' })).toHaveClass(
      'bg-(--button-secondary-background)',
      'text-(--button-secondary-foreground)'
    )

    rerender(<Button variant="outline">Outline</Button>)
    expect(screen.getByRole('button', { name: 'Outline' })).toHaveClass(
      'border-(--outline-border-color)',
      'text-(--outline-foreground)'
    )

    rerender(<Button variant="ghost">Ghost</Button>)
    expect(screen.getByRole('button', { name: 'Ghost' })).toHaveClass('text-(--ghost-foreground)')
  })

  it('should merge child className with button className', () => {
    render(
      <Button asChild className="underline">
        <a href="/home" className="italic">
          Home
        </a>
      </Button>
    )

    const link = screen.getByRole('link', { name: /Home/i })

    expect(link.className).toContain('underline')
    expect(link.className).toContain('italic')
  })

  it('should compose onClick handlers from both button and child', async () => {
    const buttonHandle = vi.fn()
    const childHandle = vi.fn()

    render(
      <Button asChild onClick={buttonHandle}>
        <a href="/home" onClick={childHandle}>
          Home
        </a>
      </Button>
    )

    await userEvent.click(screen.getByRole('link', { name: /Home/i }))

    expect(buttonHandle).toHaveBeenCalledTimes(1)
    expect(childHandle).toHaveBeenCalledTimes(1)
  })

  it('should forward ref to child element when asChild is true', () => {
    const ref = vi.fn()

    render(
      <Button asChild ref={ref}>
        <a href="/home">Home</a>
      </Button>
    )

    expect(ref).toHaveBeenCalledWith(expect.any(HTMLAnchorElement))
  })

  it('should render normally when asChild is false', () => {
    render(<Button>Label</Button>)

    const button = screen.getByRole('button', { name: /label/i })
    expect(button).toBeInTheDocument()
    expect(button).toHaveAttribute('type', 'button')
    expect(button).toHaveAttribute('data-slot', 'button')
  })

  it('should allow overriding the default button type', () => {
    render(<Button type="submit">Submit</Button>)

    expect(screen.getByRole('button', { name: /submit/i })).toHaveAttribute('type', 'submit')
  })

  it('should not inject type attribute onto non-button child when asChild is true', () => {
    render(
      <Button asChild>
        <a href="/home">Home</a>
      </Button>
    )

    const link = screen.getByRole('link', { name: /home/i })
    expect(link).not.toHaveAttribute('type')
    expect(link).toHaveAttribute('data-slot', 'button')
  })

  it('should export buttonVariants helper', () => {
    const classes = buttonVariants({ variant: 'primary', size: 'sm' })
    expect(classes).toContain('bg-(--button-primary-background)')
    expect(classes).toContain('h-8')
  })
})
