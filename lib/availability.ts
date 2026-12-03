import { dateRange, nightsBetween } from './dates'
import type { Reservation, Room } from './types'

const HOLDS_ROOM: Reservation['status'][] = ['confirmed', 'checked_in']
export const holdsRoom = (r: Reservation) => HOLDS_ROOM.includes(r.status)

/** Two stays clash when each starts before the other ends. Check-out day is free for a new arrival. */
export const overlaps = (aIn: string, aOut: string, bIn: string, bOut: string) => aIn < bOut && aOut > bIn

export function findConflict(reservations: Reservation[], roomId: string, checkIn: string, checkOut: string, ignoreId?: string) {
  return reservations.find(
    (r) => r.id !== ignoreId && r.roomId === roomId && holdsRoom(r) && overlaps(checkIn, checkOut, r.checkIn, r.checkOut),
  )
}

const sellableRoom = (room: Room) => room.active !== false && room.hk !== 'ooo'

/** Specific rooms that are free for the whole stay (in service, no clashing booking). */
export function freeRooms(rooms: Room[], reservations: Reservation[], checkIn: string, checkOut: string, typeId?: string, ignoreId?: string) {
  return rooms.filter(
    (room) => (!typeId || room.typeId === typeId) && sellableRoom(room) && !findConflict(reservations, room.id, checkIn, checkOut, ignoreId),
  )
}

/**
 * Sellable inventory for a room type: for each night, sellable rooms minus every
 * booking of that type (assigned or not). The stay is limited by its tightest night.
 */
export function typeAvailability(rooms: Room[], reservations: Reservation[], typeId: string, checkIn: string, checkOut: string, ignoreId?: string) {
  const sellable = rooms.filter((r) => r.typeId === typeId && sellableRoom(r)).length
  const nights = dateRange(checkIn, Math.max(1, nightsBetween(checkIn, checkOut)))
  const ofType = reservations.filter((r) => r.typeId === typeId && holdsRoom(r) && r.id !== ignoreId)
  return Math.min(...nights.map((night) => sellable - ofType.filter((r) => r.checkIn <= night && r.checkOut > night).length))
}

/** Rooms sold on a given night (any type), including stays that have since checked out. */
export function occupiedOn(reservations: Reservation[], night: string) {
  return reservations.filter((r) => (r.status === 'confirmed' || r.status === 'checked_in' || r.status === 'checked_out') && r.checkIn <= night && r.checkOut > night).length
}

export const sellableCount = (rooms: Room[]) => rooms.filter(sellableRoom).length
