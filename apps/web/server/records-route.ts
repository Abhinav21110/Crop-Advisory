import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwner } from "../lib/auth/principal";
import { assertMutationRequest } from "../lib/auth/security";
import { privateHeaders, failure } from "./http";
import {
  createRecord,
  deleteRecord,
  getRecord,
  listRecords,
  updateRecord,
  type Table,
} from "./services/core";
type Context = { params: Promise<{ id: string }> };
export function collection(table: Table) {
  return {
    GET: async (request: Request) => {
      try {
        const { ownerId } = await requireOwner();
        const filters: Record<string, string> = {};
        for (const [key, value] of new URL(request.url).searchParams)
          filters[key] = value;
        return NextResponse.json(
          { items: await listRecords(table, ownerId, filters) },
          { headers: privateHeaders },
        );
      } catch (error) {
        return failure(error);
      }
    },
    POST: async (request: Request) => {
      try {
        assertMutationRequest(request);
        const { ownerId } = await requireOwner();
        return NextResponse.json(
          await createRecord(table, ownerId, await request.json()),
          { status: 201, headers: privateHeaders },
        );
      } catch (error) {
        return failure(error);
      }
    },
  };
}
export function record(table: Table) {
  return {
    GET: async (_request: Request, context: Context) => {
      try {
        const { ownerId } = await requireOwner();
        return NextResponse.json(
          await getRecord(table, ownerId, (await context.params).id),
          { headers: privateHeaders },
        );
      } catch (error) {
        return failure(error);
      }
    },
    PATCH: async (request: Request, context: Context) => {
      try {
        assertMutationRequest(request);
        const { ownerId } = await requireOwner();
        const body = z
          .object({
            expectedVersion: z.number().int().positive(),
            changes: z.record(z.string(), z.unknown()),
          })
          .strict()
          .parse(await request.json());
        return NextResponse.json(
          await updateRecord(
            table,
            ownerId,
            (await context.params).id,
            body.expectedVersion,
            body.changes,
          ),
          { headers: privateHeaders },
        );
      } catch (error) {
        return failure(error);
      }
    },
    DELETE: async (request: Request, context: Context) => {
      try {
        assertMutationRequest(request);
        const { ownerId } = await requireOwner();
        const body = z
          .object({ expectedVersion: z.number().int().positive() })
          .strict()
          .parse(await request.json());
        return NextResponse.json(
          await deleteRecord(
            table,
            ownerId,
            (await context.params).id,
            body.expectedVersion,
          ),
          { headers: privateHeaders },
        );
      } catch (error) {
        return failure(error);
      }
    },
  };
}
